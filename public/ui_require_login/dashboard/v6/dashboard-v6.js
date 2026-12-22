const defaultData = {
  flow: "-",
  style: "-",
  buyer: "-",
  orderNo: "-",
  smv: "-",
  worker_at: "-",
  worker_tg: "-",
  styleQty: "-",
  startDate: "-",
  completeDate: "-",
  dailyTarget: "-",
  targetNow: "-",
  output: "-",
  banlance1: "-",
  banlance2: "-",
  banlance3: "-",
  percent1: "-",
  percent2: "-",
  percent3: "-",
  hr1: "-",
  hr2: "-",
  hr3: "-",
  accQty: "-",
  defectQty: "-",
  defectPercent: "-",
  flowEfficiency: "-",
};

function updateClock() {
  const now = new Date();
  const y = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const h = String(now.getHours()).padStart(2, "0");
  const mi = String(now.getMinutes()).padStart(2, "0");
  const s = String(now.getSeconds()).padStart(2, "0");
  document.getElementById("live-date").textContent = `${y}-${mo}-${d}`;
  document.getElementById("live-time").textContent = `${h}:${mi}:${s}`;
}

function renderDefects(defects = []) {
  const container = document.getElementById("defectList");
  container.innerHTML = "";
  if (!defects.length) {
    container.textContent = "No defects";
    return;
  }

  defects.slice(0, 5).forEach((item) => {
    const row = document.createElement("div");
    row.className = "defect-item";
    const count = document.createElement("span");
    count.className = "defect-count";
    count.textContent = item?.reWorkQty;
    const name = document.createElement("span");
    name.className = "defect-name";
    name.textContent = item?.description;
    row.appendChild(count);
    row.appendChild(name);
    container.appendChild(row);
  });
}

// function calculateTargetNow(dailyTarget, workingHours) {
//   if (workingHours <= 0) return 0;

//   const startTime = new Date();
//   startTime.setHours(7, 30, 0, 0);
//   const elapsedMinutes = Math.max(
//     0,
//     (Date.now() - startTime.getTime()) / (1000 * 60),
//   );
//   return Math.floor(elapsedMinutes * (dailyTarget / workingHours / 60));
// }

function calculateTargetNow(dailyTarget, workingHours) {
  if (workingHours <= 0) return 0;

  const now = new Date();

  const startTime = new Date();
  startTime.setHours(7, 30, 0, 0);

  const lunchStart = new Date();
  lunchStart.setHours(11, 0, 0, 0);

  const lunchEnd = new Date();
  lunchEnd.setHours(12, 0, 0, 0);

  const elapsedMinutes = Math.max(
    0,
    (now.getTime() - startTime.getTime()) / 60000
  );

  const lunchMinutes = Math.max(
    0,
    (
      Math.min(now.getTime(), lunchEnd.getTime()) -
      lunchStart.getTime()
    ) / 60000
  );

  const actualMinutes = Math.min(
    workingHours * 60,
    Math.max(0, elapsedMinutes - lunchMinutes)
  );

  return Math.floor(
    actualMinutes * (dailyTarget / workingHours / 60)
  );
}

function renderFlowDashboard(data) {
  document.getElementById("flowName").innerText = data.flow;
  document.getElementById("style").innerText = data.style;
  document.getElementById("brand").innerHTML = data.buyer;
  document.getElementById("po").innerText = data.orderNo;
  document.getElementById("smv").innerText = data.smv;
  document.getElementById("workerAt").innerText = data.worker_at;
  document.getElementById("workerTg").innerText = data.worker_tg;
  document.getElementById("styleQty").innerText = data.styleQty;
  document.getElementById("startDate").innerText = data.startDate;
  document.getElementById("completeDate").innerText = data.completeDate;
  document.getElementById("dailyTarget").innerText = data.dailyTarget;
  document.getElementById("targetNow").innerText = data.targetNow;
  document.getElementById("output").innerText = data.output;
  document.getElementById("output1").innerText = data.output;
  document.getElementById("banlance1").innerText = data.banlance1;
  document.getElementById("banlance2").innerText = data.banlance2;
  document.getElementById("banlance3").innerText = data.banlance3;
  document.getElementById("percent1").innerText = data.percent1;
  document.getElementById("percent2").innerText = data.percent2;
  document.getElementById("percent3").innerText = data.percent3;
  document.getElementById("hr1").innerText = data.hr1 != '-' ? `${data.hr1} Hr` : data.hr1;
  document.getElementById("hr2").innerText = data.hr2 != '-' ? `${data.hr2} Hr` : data.hr2;
  document.getElementById("hr3").innerHTML = data.hr3 != '-' ? `${data.hr3} Hr <span class="time-day">(${data.day3} Days)</span>` : data.hr3;
  document.getElementById("accQty").innerText = data.accQty;
  document.getElementById("defectQty").innerText = data.defectQty;
  document.getElementById("defectPercent").innerText = data.defectPercent;
  document.getElementById("flowEfficiency").innerText = data.flowEfficiency;

  ["banlance1", "banlance2", "banlance3"].forEach(id => {
    const el = document.getElementById(id);
    const value = Number(el.innerText);

    el.classList.toggle("balance-positive", value > 0);
    el.classList.toggle("balance-negative", value < 0);
  });
}

let slideInterval = null;
let refreshInterval = null;
let displayedStyleKey = null;
let bottleneckDataByStyle = new Map();
let activeBottleneckKey = null;

const dashboardChannel = new BroadcastChannel("kanban-dashboard");

function renderBottleneckLine(flow, style) {
  const line = document.getElementById("bottleneckLine");
  const status = document.getElementById("bottleneckStatus");

  if (!line || !status) return;

  const key = `${flow}|${style}`;
  activeBottleneckKey = key;
  const steps = bottleneckDataByStyle.get(key) || [];

  line.innerHTML = "";

  if (!steps.length) {
    const empty = document.createElement("div");
    empty.className = "bottleneck-empty";
    empty.textContent = "Chưa có dữ liệu công đoạn trong ngày";
    line.appendChild(empty);

    status.textContent = "Làm mới mỗi 30 phút";
    status.classList.remove("is-error");
    return;
  }

  const analyzed = steps.map((step, index) => {
    const previousQty =
      index > 0 ? Number(steps[index - 1].qty || 0) : null;
    const qty = Number(step.qty || 0);

    return {
      ...step,
      gap: previousQty === null ? null : previousQty - qty,
    };
  });

  const positiveGaps = analyzed.filter((step) => step.gap > 0);
  const maxGap = positiveGaps.length
    ? Math.max(...positiveGaps.map((step) => step.gap))
    : 0;

  analyzed.forEach((step) => {
    const item = document.createElement("div");
    item.className = "bottleneck-step";

    const isBottleneck = maxGap > 0 && step.gap === maxGap;
    if (isBottleneck) item.classList.add("is-bottleneck");

    const stepNo = document.createElement("span");
    stepNo.className = "bottleneck-step-no";
    stepNo.textContent = String(step.stepNo);

    const dot = document.createElement("span");
    dot.className = "bottleneck-step-dot";

    const qty = document.createElement("span");
    qty.className = "bottleneck-step-qty";
    qty.textContent = Number(step.qty).toLocaleString("vi-VN");

    const gap = document.createElement("span");
    gap.className = "bottleneck-step-gap";
    gap.textContent =
      step.gap === null
        ? "Qty"
        : `Δ ${step.gap > 0 ? "+" : ""}${Number(step.gap).toLocaleString("vi-VN")}`;

    item.append(stepNo, dot, qty, gap);
    line.appendChild(item);
  });

  const bottlenecks = analyzed.filter(
    (step) => maxGap > 0 && step.gap === maxGap
  );

  status.classList.remove("is-error");
  status.textContent = bottlenecks.length
    ? `Điểm nghẽn: Step ${bottlenecks.map((step) => step.stepNo).join(", ")} · Δ ${maxGap.toLocaleString("vi-VN")}`
    : "Chưa phát hiện điểm nghẽn";
}

async function loadBottleneckData(flow) {
  try {
    const response = await authFetch(
      `/api/monitor/flowDashboard?flow=${encodeURIComponent(flow)}&includeBottleneck=1`
    );

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const result = await response.json();

    if (result.ready === false) {
      return;
    }

    if (!Array.isArray(result?.data)) {
      throw new Error("Dữ liệu công đoạn không đúng định dạng");
    }

    const grouped = new Map();

    result.data.forEach((row) => {
      const rowFlow = row.Flow ?? row.flow ?? flow;
      const style = row.Style ?? row.style;
      const stepNo = row.StepNo ?? row.stepNo;
      const groupKey = `${rowFlow}|${style}`;

      if (!grouped.has(groupKey)) {
        grouped.set(groupKey, []);
      }

      grouped.get(groupKey).push({
        stepNo: String(stepNo),
        numericStepNo: Number(stepNo),
        qty: Number(row.Qty ?? row.qty ?? 0),
      });
    });

    grouped.forEach((steps) => {
      steps.sort((a, b) => a.numericStepNo - b.numericStepNo);
    });

    bottleneckDataByStyle = grouped;

    if (activeBottleneckKey) {
      const [activeFlow, activeStyle] = activeBottleneckKey.split("|");
      renderBottleneckLine(activeFlow, activeStyle);
    }
  } catch (err) {
    console.error("Failed to load sewing bottleneck data:", err);

    const status = document.getElementById("bottleneckStatus");
    if (status) {
      status.textContent = "Không tải được dữ liệu điểm nghẽn";
      status.classList.add("is-error");
    }
  }
}

async function loadFlowDashboard() {
  try {
    const flow = window.location.pathname.split("/").pop();
    const response = await authFetch(`/api/monitor/flowDashboard?flow=${flow}`);

    const data = await response.json();

    if (!data || !data.infoData?.length) {
      if (slideInterval) {
        clearInterval(slideInterval);
        slideInterval = null;
      }
      displayedStyleKey = null;
      const styleNavigation = document.getElementById("styleNavigation");
      if (styleNavigation) {
        styleNavigation.hidden = true;
      }

      renderFlowDashboard(defaultData);
      renderDefects([]);
      renderBottleneckLine("-", "-");
      return;
    }

    const smvMap = {};
    const accMap = {};
    const outputMap = {};
    const defectMap = {};

    data.smvData?.forEach((item) => {
      const key = `${item.flow}|${item.style}|${item.orderNo}`;
      smvMap[key] = item;
    });

    data.accQtyStartCompeleteData?.forEach((item) => {
      const key = `${item.flow}|${item.style}|${item.orderNo}`;
      accMap[key] = item;
    });

    data.outputData?.forEach((item) => {
      const key = `${item.flow}|${item.style}|${item.orderNo}`;
      outputMap[key] = item;
    });

    data.defectsData?.forEach((item) => {
      const key = `${item.flow}|${item.style}|${item.orderNo}`;
      if (!defectMap[key]) {
        defectMap[key] = [];
      }
      defectMap[key].push(item);
    });

    const workers = data.workersData?.find((x) => x.igm_dept === flow) || {};

    //VẤN ĐỀ 10: Gom các PO cùng Flow + Style thành một nhóm
    // Gộp các PO cùng Flow + Style
    const styleGroupsMap = new Map();

    data.infoData.forEach((item) => {
      const styleKey = `${item.flow}|${item.style}`;

      if (!styleGroupsMap.has(styleKey)) {
        styleGroupsMap.set(styleKey, {
          flow: item.flow,
          style: item.style,
          buyer: item.buyer,
          orderNos: [],
          poItems: [],
          styleQty: 0,
        });
      }

      const group = styleGroupsMap.get(styleKey);

      if (!group.orderNos.includes(item.orderNo)) {
        group.orderNos.push(item.orderNo);
      }

      group.poItems.push(item);
      group.styleQty += Number(item.styleQty || 0);
    });

    const styleGroups = Array.from(styleGroupsMap.values());

    // [VẤN ĐỀ 1] Chia công nhân theo Flow + Style
    const keyOf = (p) => `${p.flow}|${p.style}|${p.orderNo}`;
    const styleKeyOf = (p) => `${p.flow}|${p.style}`;

    // Giữ nguyên số PO thực tế
    const poCount = data.infoData.length;

    // Xếp hạng Style theo tổng Output trong ngày
    const rankedStyles = [...styleGroups].sort((a, b) => {
      const outputA = a.poItems.reduce(
        (sum, p) => sum + Number(outputMap[keyOf(p)]?.output || 0), 0
      );
      const outputB = b.poItems.reduce(
        (sum, p) => sum + Number(outputMap[keyOf(p)]?.output || 0), 0
      );

      return outputB - outputA ||
        String(a.style).localeCompare(String(b.style));
    });

    const styleCount = styleGroups.length;

    // Công nhân kế hoạch
    const totalWorkerTg = Number(workers.worker_tg || 0);
    const baseShare = Math.floor(totalWorkerTg / styleCount);
    const remainder = totalWorkerTg % styleCount;

    const workerShareMap = {};
    rankedStyles.forEach((group, i) => {
      workerShareMap[styleKeyOf(group)] =
        baseShare + (i < remainder ? 1 : 0);
    });

    // Công nhân thực tế
    const totalWorkerAt = Number(workers.worker_at || 0);
    const baseShareAt = Math.floor(totalWorkerAt / styleCount);
    const remainderAt = totalWorkerAt % styleCount;

    const workerAtShareMap = {};
    rankedStyles.forEach((group, i) => {
      workerAtShareMap[styleKeyOf(group)] =
        baseShareAt + (i < remainderAt ? 1 : 0);
    });
    // end

    let currentIndex = styleGroups.findIndex(
      (item) => `${item.flow}|${item.style}` === displayedStyleKey
    );

    if (currentIndex < 0) {
      currentIndex = 0;
    }

    function renderCurrent() {
      const info = styleGroups[currentIndex];

      if (!info) {
        renderFlowDashboard(defaultData);
        renderDefects([]);
        return;
      }

      const key = styleKeyOf(info);
      displayedStyleKey = key;

      const styleNavigation = document.getElementById("styleNavigation");
      const styleNavigationPage = document.getElementById("styleNavigationPage");

      if (styleNavigation) {
        styleNavigation.hidden = styleGroups.length <= 1;
      }

      if (styleNavigationPage) {
        styleNavigationPage.textContent =
          `${currentIndex + 1} / ${styleGroups.length}`;
      }

      renderBottleneckLine(info.flow, info.style);

      // Lấy danh sách PO thuộc Style
      const poItems = info.poItems;

      // SMV: Các PO cùng Style có cùng SMV
      const smvValues = poItems
        .map((p) => Number(smvMap[keyOf(p)]?.smv || 0))
        .filter((value) => value > 0);

      const smv = smvValues.length > 0
        ? smvValues[0].toFixed(2)
        : "0.00";

      // Tổng ACC của các PO
      const accQtyGroup = poItems.reduce(
        (sum, p) => sum + Number(accMap[keyOf(p)]?.accQty || 0),
        0
      );

      // Tổng Output trong ngày
      const outputQtyGroup = poItems.reduce(
        (sum, p) => sum + Number(outputMap[keyOf(p)]?.output || 0),
        0
      );

      // Gộp lỗi của các PO cùng Style theo nguyên nhân
      const defectMapByReason = new Map();

      poItems.forEach((po) => {
        const poKey = keyOf(po);
        const poDefects = defectMap[poKey] || [];

        poDefects.forEach((item) => {
          const reason = String(item.description || "Unknown");

          if (!defectMapByReason.has(reason)) {
            defectMapByReason.set(reason, {
              ...item,
              reWorkQty: 0,
            });
          }

          defectMapByReason.get(reason).reWorkQty +=
            Number(item.reWorkQty || 0);
        });
      });

      const defects = [...defectMapByReason.values()].sort(
        (a, b) => Number(b.reWorkQty) - Number(a.reWorkQty)
      );

      // Ngày bắt đầu sớm nhất
      const startDates = poItems
        .map((p) => accMap[keyOf(p)]?.startDate)
        .filter(Boolean)
        .sort();

      const groupStartDate = startDates.length > 0
        ? startDates[0]
        : null;

      // Thông tin công nhân theo Style
      const work_hr = workers?.work_hr || 0;
      const worker_tg = workers?.worker_tg || 0;
      const worker_share = workerShareMap[key] ?? worker_tg;
      const worker_at = workers?.worker_at || 0;
      const worker_at_share = workerAtShareMap[key] ?? worker_at;
      const num_eff = workers?.num_eff;

      // Hiệu quả chuyền
      const flowEfficiency = workers.num_eff
        ? Math.ceil(workers.num_eff * 100) + "%"
        : "0%";

      // ==THỰC TẾ==
      // Thực tế row3
      const accQty = accQtyGroup;
      // Thực tế row1 và row2
      const outputQty = outputQtyGroup;

      // ==CHẤT LƯỢNG==
      // Số lượng lỗi
      const defectQty = defects.reduce(
        (sum, x) => sum + Number(x.reWorkQty),
        0,
      );
      // Phần trăm lỗi
      const defectPercent =
        outputQty > 0 ? Math.ceil((defectQty / outputQty) * 100) + "%" : "0%";

      // ==KẾ HOẠCH==
      // Kế hoạch row1 = (60 / smv) x số giờ làm việc x số công nhân kế hoạch x số hiêu quả -> Kết quả làm tròn lên
      /*const dailyTarget =
        smv > 0 ? Math.ceil((60 / smv) * work_hr * worker_tg * num_eff) : 0; */
      const dailyTarget =
        smv > 0 ? Math.ceil((60 / smv) * work_hr * worker_share * num_eff) : 0;

      // Kế hoạch row3
      const styleQty = Number(info?.styleQty || 0);

      // ==KẾ HOẠCH & PHẦN TRĂM ROW2==
      // Kế hoạch row2
      let targetNow = 0;
      // Phần trăm row2
      let percent2 = "0%";

      // Thời gian công nhân bắt đầu làm việc từ 7h30 -> 16h30
      const now = new Date();
      const startTime = new Date();
      startTime.setHours(7, 30, 0, 0);

      const endTime = new Date(startTime);
      const workHours = Number(workers.work_hr || 0);
      // + workHours + 1 giờ nghỉ trưa
      endTime.setHours(
        endTime.getHours() + workHours + 1
      )

      // Nếu Thực tế row2 >= Kế hoạch row1 (dailyTargetStyle) thì Kế hoạch row2 = 0 & Phần trăm row2 = 100%
      // Ngược lại Thực tế row2 < Kế hoạch row1
      //   + Thời điểm xem báo cáo > 16h30: Kế hoạch row2 = Kế hoạch row1 & Phần trăm row2 = Thực tế row2 / Kế hoạch row1 x 100
      //   + Thời điểm xem báo cáo < 16h30:
      //     + nếu kế hoạch row1 (dailyTarget) > Kế hoạch row3 (styleQty) thì
      //        - Kế hoạch row2 = Số phút từ 7h30 đến thời điểm xem báo cáo x（Kế hoạch row1 (dailyTarget) / Số giờ làm việc của công nhân / 60）
      //        - Kế hoạch row2 = Số phút từ 7h30 đến thời điểm xem báo cáo x（Kế hoạch row1 (dailyTargetStyle) / Số giờ làm việc của công nhân / 60）
      //     - Phần trăm row2 = (Thực tế row2 / Kế hoạch row2) x 100 -> Kết quả làm tròn lên

      const dailyTargetStyle = dailyTarget > styleQty ? styleQty : dailyTarget;

      if (outputQty >= dailyTargetStyle) {
        targetNow = 0;
        percent2 = "100%";
      } else if (now > endTime) {
        targetNow = dailyTargetStyle;
        percent2 = dailyTargetStyle > 0 ? Math.ceil((outputQty / dailyTargetStyle) * 100) + "%" : "0%";
      } else if (now >= startTime) {
        if (dailyTarget > styleQty) {
          targetNow = calculateTargetNow(dailyTarget, workers.work_hr);
        } else {
          targetNow = calculateTargetNow(dailyTargetStyle, workers.work_hr);
        }
        percent2 = targetNow > 0 ? Math.ceil((outputQty / targetNow) * 100) + "%" : "0%";
      }

      // ==CÒN LẠI==
      // Còn lại row1 = Kế hoạch row1 - Thực tế row1
      const banlance1 = outputQty - dailyTargetStyle;
      // Còn lại row2 = Kế hoạch row2 - Thực tế row2
      const banlance2 = targetNow === 0 ? 0 : outputQty - targetNow;
      // Còn lại row3 = Kế hoạch row3 - Thực tế row3
      const banlance3 = accQty - styleQty;

      // ==PHẦN TRĂM==
      // Phần trăm row1 = Thực tế row1 / Kế hoạch row1 x 100 -> Kết quả làm tròn lên
      const percent1 =
        dailyTargetStyle > 0
          ? Math.ceil((outputQty / dailyTargetStyle) * 100) + "%"
          : "0%";
      // Phần trăm row3 = Thực tế row3 / Kế hoạch row3 x 100 -> Kết quả làm tròn lên
      const percent3 =
        styleQty > 0 ? Math.ceil((accQty / styleQty) * 100) + "%" : "0%";

      // ==THỜI GIAN==
      // Hr row1 = (Còn lại row1 x smv ) / Số công nhân kế hoạch / 60
      // const hr1 = worker_tg > 0 ? (((banlance1 * -1) * smv) / worker_tg / 60) : 0;
      const hr1 = worker_share > 0 ? (((banlance1 * -1) * smv) / worker_share / 60) : 0;
      // Day row1 đặt = 1
      const day1 = 1;

      // Hr row2 = (Còn lại row2 x smv ) / Số công nhân kế hoạch / 60
      // const hr2 = worker_tg > 0 ? (((banlance2 * -1) * smv) / worker_tg / 60) : 0;
      const hr2 = worker_share > 0 ? (((banlance2 * -1) * smv) / worker_share / 60) : 0;
      // Day row1 đặt = 1
      const day2 = 1;

      // Hr row3 = (Còn lại row3 / Kế hoạch row1) x 24 -> Kết quả làm tròn lên
      const hr3 = dailyTargetStyle > 0 ? Math.ceil((banlance3 * -1 / dailyTargetStyle) * 24) : 0;
      // Day row3 = Còn lại row3 / Kế hoạch row1 -> Kết quả làm tròn lên
      const day3 =
        dailyTargetStyle > 0 ? Math.ceil((banlance3 * -1) / dailyTargetStyle) : 0;

      const startDate = groupStartDate ? groupStartDate.split("T")[0] : "-";
      const today = new Date(
        new Date().getFullYear(),
        new Date().getMonth(),
        new Date().getDate(),
      );
      today.setDate(today.getDate() + day3);
      const completeDate = today.toISOString().split("T")[0];

      renderFlowDashboard({
        // flow: ['SEWING-GD-F1-06A'].includes(info.flow) ? 'GY-1' : info.flow, // Fake flow date
        flow: info.flow,
        style: info.style,
        buyer: info.buyer,
        orderNo: info.orderNos.join(" / "),
        smv,
        // worker_at,
        // worker_tg,
        worker_at: worker_at_share, // Công nhân thực tế phân bổ theo Style
        worker_tg: worker_share,    // Công nhân kế hoạch phân bổ theo Style
        styleQty,
        startDate,
        completeDate,
        dailyTarget: dailyTarget > styleQty ? styleQty : dailyTarget, // Kế hoạch row1 > row3 thì row1 = row3, ngược lại row1 = chính nó
        targetNow,
        output: outputQty,
        banlance1,
        banlance2,
        banlance3,
        percent1,
        percent2,
        percent3,
        hr1: hr1 > 0 ? hr1.toFixed(2) : 0,
        hr2: hr2 > 0 ? hr2.toFixed(2) : 0,
        hr3,
        day3,
        accQty,
        defectQty,
        defectPercent,
        flowEfficiency,
      });

      renderDefects(defects);
    }

    function changeStyle(direction) {
      if (!styleGroups.length) return;

      currentIndex =
        (currentIndex + direction + styleGroups.length) % styleGroups.length;

      renderCurrent();
    }

    function startStyleRotation() {
      if (slideInterval) {
        clearInterval(slideInterval);
        slideInterval = null;
      }

      if (styleGroups.length > 1) {
        slideInterval = setInterval(() => {
          changeStyle(1);
        }, 20000);
      }
    }

    const previousStyleBtn = document.getElementById("previousStyleBtn");
    const nextStyleBtn = document.getElementById("nextStyleBtn");

    if (previousStyleBtn) {
      previousStyleBtn.onclick = () => {
        changeStyle(-1);
        startStyleRotation();
      };
    }

    if (nextStyleBtn) {
      nextStyleBtn.onclick = () => {
        changeStyle(1);
        startStyleRotation();
      };
    }

    renderCurrent();
    startStyleRotation();

    dashboardChannel.postMessage({
      type: "dashboard-updated",
      flow,
    });
  } catch (err) {
    console.error(err);
    renderFlowDashboard(defaultData);
  }
}

loadFlowDashboard();
const initialFlow = window.location.pathname.split("/").pop();

function connectBottleneckStream(flow) {
  const controller = new AbortController();
  let retryTimer = null;
  let stopped = false;

  async function connect() {
    if (stopped) return;

    try {
      const response = await authFetch(
        `/api/monitor/bottleneck-stream?flow=${encodeURIComponent(flow)}`,
        {
          method: "GET",
          headers: {
            Accept: "text/event-stream",
          },
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      if (!response.body) {
        throw new Error("Trình duyệt không hỗ trợ đọc luồng dữ liệu");
      }

      // Khi kết nối thành công, lấy dữ liệu cache mới nhất.
      loadBottleneckData(flow);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let buffer = "";

      while (!stopped) {
        const { value, done } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // Mỗi sự kiện SSE kết thúc bằng một dòng trống.
        let separator;

        while ((separator = buffer.match(/\r?\n\r?\n/))) {
          const eventBlock = buffer.slice(0, separator.index);
          buffer = buffer.slice(
            separator.index + separator[0].length
          );

          const lines = eventBlock.split(/\r?\n/);
          const eventLine = lines.find((line) =>
            line.startsWith("event:")
          );

          const eventName = eventLine
            ? eventLine.slice("event:".length).trim()
            : "";

          if (eventName === "bottleneck-updated") {
            loadBottleneckData(flow);
          }
        }
      }

      if (!stopped) {
        throw new Error("Kết nối cập nhật điểm nghẽn đã đóng");
      }
    } catch (err) {
      if (stopped || err.name === "AbortError") return;

      console.error("Mất kết nối cập nhật điểm nghẽn:", err);
      // Không thử lại liên tục nếu người dùng không có quyền xem Flow.
      if (err.message === "You do not have permission") {
        return;
      }
      // Nếu token đã mất hoặc hết hạn, authFetch/requireLogin sẽ
      // chuyển người dùng về trang đăng nhập.
      if (!getToken() || isTokenExpired(getToken())) {
        return;
      }

      // Thử kết nối lại sau 5 giây.
      retryTimer = setTimeout(connect, 5000);
    }
  }

  connect();

  window.addEventListener(
    "beforeunload",
    () => {
      stopped = true;
      clearTimeout(retryTimer);
      controller.abort();
    },
    { once: true }
  );
}

connectBottleneckStream(initialFlow);

updateClock();
setInterval(updateClock, 1000);

refreshInterval = setInterval(() => {
  loadFlowDashboard();
}, 180000);

const flowItem = document.querySelector(".flow-item");

flowItem.addEventListener("click", function () {
  const flowValue = document.getElementById("flowName").textContent.trim();
  const styleValue = document.getElementById("style").textContent.trim();
  const poValue = document.getElementById("po").textContent.trim();

  if (!flowValue || flowValue === "-" || !styleValue || styleValue === "-" || !poValue || poValue === "-") {
    return;
  }

  window.location.href = `/login/pms/monitor/semiFGoods/${flowValue}`;
});

document.addEventListener("DOMContentLoaded", () => {
  const homeButton = document.querySelector(".floating-home");
  const homeButtonSlot = document.getElementById("homeButtonSlot");

  if (homeButton && homeButtonSlot) {
    homeButtonSlot.appendChild(homeButton);
  }
});
