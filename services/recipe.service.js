const dashboardRepository = require("../repositories/dashboard.repository");

function timeToMinutes(value) {
    if (value === null || value === undefined) return null;

    const match = String(value).match(/^(\d{1,2}):(\d{2})/);
    if (!match) return null;

    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;

    return hours * 60 + minutes;
}

function calculateWorkedHours(now, startTime, workHours) {
    if (!Number.isFinite(workHours) || workHours <= 0 || now <= startTime) {
        return 0;
    }
    // Tổng thời gian từ lúc bắt đầu làm việc đến hiện tại
    const elapsedMinutes = (now.getTime() - startTime.getTime()) / 60000;
    // Thời gian nghỉ trưa: 11:00 - 12:00.
    const lunchStart = new Date(startTime);
    lunchStart.setHours(11, 0, 0, 0);
    const lunchEnd = new Date(startTime);
    lunchEnd.setHours(12, 0, 0, 0);
    // Tính thời gian nghỉ trưa đã diễn ra
    const breakMinutes = Math.max(
        0,
        (Math.min(now.getTime(), lunchEnd.getTime()) - lunchStart.getTime()) / 60000
    );
    // Số giờ làm việc thực tế sau khi trừ nghỉ trưa.
    const actualWorkedHours = Math.max(0, elapsedMinutes - breakMinutes) / 60;
    // Giới hạn theo số giờ làm việc trong kanban_plan.work_hr.
    return Math.min(actualWorkedHours, workHours);
}

async function recipeTarget(flow) {
    const [infoData, smvData, workerData, outputData, accQtyStartCompeleteData] = await Promise.all([
        dashboardRepository.getFlowStyleInfo(flow),
        dashboardRepository.getFlowStyleSMV(flow),
        dashboardRepository.getWorkerQty(flow),
        dashboardRepository.getFlowStyleOutput(flow),
        dashboardRepository.getFlowStyleAccQtyStartCompelete(flow)
    ]);

    if (infoData.length === 0) {
        return {
            percent2: null,
            dailyTarget: 0,
            poCount: 0,
            total: 0,
            startDate: null,
            daysFromStart: null
        };
    }

    const now = new Date();
    const todayDay = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const latestStart = accQtyStartCompeleteData.reduce((latest, item) => {
        if (!item.startDate) return latest;
        const date = new Date(item.startDate);
        if (Number.isNaN(date.getTime())) return latest;

        const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
        if (day > todayDay || (latest && day <= latest.day)) return latest;
        return { startDate: item.startDate, day };
    }, null);

    let daysFromStart = null;
    if (latestStart) {
        let count = 1;
        for (let day = latestStart.day + 86400000; day <= todayDay; day += 86400000) {
            if (new Date(day).getUTCDay() !== 0) count++;
        }
        daysFromStart = count;
    }

    const keyOf = (item) => `${item.flow}|${item.style}|${item.orderNo}`;
    const smvMap = new Map(smvData.map((item) => [keyOf(item), Number(item.smv || 0)]));
    const outputMap = new Map(outputData.map((item) => [keyOf(item), Number(item.output || 0)]));

    const workers = workerData.find((item) => item.igm_dept === flow) || {};
    const totalWorkerTg = Number(workers.worker_tg || 0);
    const actualWorkers = Number(workers.worker_at || 0);
    const work_hr = Number(workers.work_hr || 0);
    const num_eff = Number(workers.num_eff || 0);

    const poCount = infoData.length;
    // Gộp các PO theo Flow + Style
    const styleGroupsMap = new Map();

    infoData.forEach((po) => {
        const styleKey = `${po.flow}|${po.style}`;

        if (!styleGroupsMap.has(styleKey)) {
            styleGroupsMap.set(styleKey, {
                flow: po.flow,
                style: po.style,
                poItems: [],
                styleQty: 0,
                outputQty: 0
            });
        }

        const group = styleGroupsMap.get(styleKey);

        group.poItems.push(po);
        group.styleQty += Number(po.styleQty || 0);
        group.outputQty += outputMap.get(keyOf(po)) || 0;
    });

    const styleGroups = Array.from(styleGroupsMap.values());
    const styleCount = styleGroups.length;

    // Chia công nhân kế hoạch theo số Style
    const baseShare = Math.floor(totalWorkerTg / styleCount);
    const remainder = totalWorkerTg % styleCount;

    // Style có tổng Output cao hơn nhận phần công nhân dư
    const rankedStyles = [...styleGroups].sort((a, b) =>
        b.outputQty - a.outputQty ||
        String(a.style).localeCompare(String(b.style))
    );

    let dailyTarget = 0;
    let styleQty = 0;
    let totalStandardHours = 0;

    rankedStyles.forEach((group, index) => {
        const workerShare = baseShare + (index < remainder ? 1 : 0);

        // Lấy SMV từng PO trong Style
        const smvValues = group.poItems.map(
            (po) => smvMap.get(keyOf(po)) || 0
        );

        const uniqueSmvs = [...new Set(smvValues)];

        // Chỉ dùng SMV chung khi tất cả PO có SMV hợp lệ và bằng nhau
        const smv = uniqueSmvs.length === 1 && uniqueSmvs[0] > 0
            ? uniqueSmvs[0]
            : 0;

        if (smv === 0) {
            console.warn(
                `SMV không đồng nhất hoặc không hợp lệ: ${group.style}`,
                smvValues
            );
        }

        // Target theo Style
        const calculatedTarget = smv > 0
            ? Math.ceil((60 / smv) * work_hr * workerShare * num_eff)
            : 0;

        const styleDailyTarget = Math.min(
            calculatedTarget,
            group.styleQty
        );

        dailyTarget += styleDailyTarget;

        // Tổng Output hôm nay
        styleQty += group.outputQty;

        // Giữ nguyên cách tính giờ công tiêu chuẩn theo từng PO
        group.poItems.forEach((po) => {
            const key = keyOf(po);
            const poSmv = smvMap.get(key) || 0;
            const outputQty = outputMap.get(key) || 0;

            if (
                Number.isFinite(poSmv) &&
                poSmv > 0 &&
                Number.isFinite(outputQty) &&
                outputQty > 0
            ) {
                totalStandardHours += (outputQty * poSmv) / 60;
            }
        });
    });

    const startTime = new Date(now);
    startTime.setHours(7, 30, 0, 0);
    const actualWorkedHours = calculateWorkedHours(
        now,
        startTime,
        work_hr
    );
    // Giờ công thực tế = số công nhân thực tế × số giờ đã làm tính từ 07:30.
    const totalActualLaborHours = actualWorkers * actualWorkedHours;
    // Giờ công theo hiệu suất mục tiêu.
    const targetLaborHours = totalActualLaborHours * num_eff;
    // Hiệu suất (%) = tổng giờ công tiêu chuẩn / tổng giờ công theo hiệu suất mục tiêu × 100.
    const efficiency = Number.isFinite(targetLaborHours) && targetLaborHours > 0
        ? (totalStandardHours / targetLaborHours) * 100
        : null;
    const percent2 = efficiency !== null && Number.isFinite(efficiency)
        ? `${Number(efficiency.toFixed(2))}%`
        : null;

    return {
        percent2,
        dailyTarget,
        poCount,
        total: styleQty,
        startDate: latestStart?.startDate ?? null,
        daysFromStart
    };
}

module.exports = { recipeTarget };