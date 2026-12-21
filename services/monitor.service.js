const monitorRepository = require("../repositories/monitor.repository");
const dashboardRepository = require("../repositories/dashboard.repository");
const semiFGoodsRepository = require("../repositories/semiFGoods.repository");
const flowPlanRepository = require("../repositories/flowPlan.repository");
const recipe = require("./recipe.service")
//const recipeTest = require("./test")


// Dashboard chung
async function getMonitor() {
  const rows = await monitorRepository.getMonitorData();

  return Promise.all(
    rows.map(async data => {
      const {
        percent2,
        dailyTarget,
        poCount,
        total,
        daysFromStart
      } = await recipe.recipeTarget(data.flow);

      return {
        ...data,
        percent2,
        dailyTarget,
        poCount,
        total,
        daysFromStart
      };
    })
  );
}

// Dashboard tổ trưởng: chỉ lấy chuyền được phân quyền
async function getMonitorByUser(user) {
  const rows = await monitorRepository.getMonitorDataByUser(user);

  return Promise.all(
    rows.map(async data => {
      const metrics = await recipe.recipeTarget(data.flow);

      return {
        ...data,
        percent2: metrics.percent2,
        dailyTarget: metrics.dailyTarget,
        poCount: metrics.poCount,
        total: metrics.total,
        daysFromStart: metrics.daysFromStart
      };
    })
  );
}

async function getFlowStyleSMV(flow) {
  return dashboardRepository.getFlowStyleSMV(flow);
}

async function getFlowStyleInfo(flow) {
  return dashboardRepository.getFlowStyleInfo(flow);
}

async function getFlowStyleAccQtyStartCompelete(flow) {
  return dashboardRepository.getFlowStyleAccQtyStartCompelete(flow);
}

async function getFlowStyleOutput(flow) {
  return dashboardRepository.getFlowStyleOutput(flow);
}

async function getDefects(flow) {
  return dashboardRepository.getDefects(flow);
}

async function getWorkerQty(flow) {
  return dashboardRepository.getWorkerQty(flow);
}

async function getFlowSemiFGoods(flow) {
  return semiFGoodsRepository.getFlowSemiFGoods(flow);
}

async function getFlowPlan() {
  return dashboardRepository.getFlowPlan();
}

async function getFlowPlanByUser(user) {
  return flowPlanRepository.getFlowPlanByUser(user);
}

async function updateFlowPlan(data) {
  return flowPlanRepository.updateFlowPlan(data);
}

// Dữ liệu điểm nghẽn được lưu theo Flow.
const bottleneckCache = new Map();

// Các màn hình đang theo dõi từng Flow.
const bottleneckListeners = new Map();

// Các Flow đang được truy vấn, dùng để tránh gọi SQL trùng.
const bottleneckRequests = new Map();

const BOTTLENECK_INTERVAL_MS = 30 * 60 * 1000;

function getBottleneckFlowKey(flow) {
  return String(flow || "").trim();
}

// Trả về dữ liệu đã lưu, không truy vấn lại khi FE F5.
function getFlowStyleBottleneck(flow) {
  const flowKey = getBottleneckFlowKey(flow);

  if (!flowKey) {
    throw new Error("Flow is required");
  }

  return bottleneckCache.get(flowKey) || null;
}

// Gửi thông báo cho các màn hình đang xem Flow.
function notifyBottleneckListeners(flow, result) {
  const listeners = bottleneckListeners.get(flow);

  if (!listeners) return;

  for (const listener of listeners) {
    try {
      listener(result);
    } catch (err) {
      console.error(
        `[Bottleneck] Không gửi được thông báo cho Flow ${flow}:`,
        err
      );
    }
  }
}

// Truy vấn dữ liệu mới và lưu cache của một Flow.
async function refreshFlowStyleBottleneck(flow) {
  const flowKey = getBottleneckFlowKey(flow);

  if (!flowKey) {
    throw new Error("Flow is required");
  }

  if (bottleneckRequests.has(flowKey)) {
    return bottleneckRequests.get(flowKey);
  }

  // Lưu mốc tại thời điểm bắt đầu truy vấn.
  const slot = Math.floor(Date.now() / BOTTLENECK_INTERVAL_MS);

  const request = (async () => {
    const data = await dashboardRepository.getFlowStyleBottleneck(flowKey);

    const result = {
      flow: flowKey,
      slot,
      updatedAt: new Date().toISOString(),
      data,
    };

    bottleneckCache.set(flowKey, result);
    notifyBottleneckListeners(flowKey, result);

    return result;
  })();

  bottleneckRequests.set(flowKey, request);

  try {
    return await request;
  } finally {
    if (bottleneckRequests.get(flowKey) === request) {
      bottleneckRequests.delete(flowKey);
    }
  }
}

// Đăng ký màn hình theo dõi một Flow.
function subscribeBottleneck(flow, listener) {
  const flowKey = getBottleneckFlowKey(flow);

  if (!flowKey) {
    throw new Error("Flow is required");
  }

  if (!bottleneckListeners.has(flowKey)) {
    bottleneckListeners.set(flowKey, new Set());
  }

  const listeners = bottleneckListeners.get(flowKey);
  listeners.add(listener);

  // Lần đầu Flow được mở sau khi BE khởi động:
  // lấy dữ liệu ban đầu nếu cache chưa có.
  const cached = bottleneckCache.get(flowKey);
  const currentSlot = Math.floor(Date.now() / BOTTLENECK_INTERVAL_MS);

  if (!cached || cached.slot !== currentSlot) {
    refreshFlowStyleBottleneck(flowKey).catch((err) => {
      console.error(
        `[Bottleneck] Không tải được dữ liệu ban đầu của ${flowKey}:`,
        err
      );
    });
  }

  // Hàm hủy đăng ký khi màn hình đóng hoặc mất kết nối.
  return () => {
    listeners.delete(listener);

    if (listeners.size === 0) {
      bottleneckListeners.delete(flowKey);
    }
  };
}

// Đồng bộ tất cả Flow hiện có màn hình theo dõi.
async function refreshActiveBottleneckFlows() {
  const flows = [...bottleneckListeners.keys()];

  if (!flows.length) return;

  console.log(
    `[Bottleneck] Bắt đầu đồng bộ ${flows.length} Flow`
  );

  // Chạy lần lượt để hạn chế số truy vấn đồng thời lên iGarment.
  for (const flow of flows) {
    // Trong lúc chờ, màn hình có thể đã đóng.
    if (!bottleneckListeners.has(flow)) continue;

    try {
      await refreshFlowStyleBottleneck(flow);
    } catch (err) {
      console.error(
        `[Bottleneck] Đồng bộ thất bại cho ${flow}:`,
        err
      );
    }
  }
}

// Lập lịch chạy tại mốc giờ tròn và giờ rưỡi.
function startBottleneckScheduler() {
  function scheduleNext() {
    const delay =
      BOTTLENECK_INTERVAL_MS -
      (Date.now() % BOTTLENECK_INTERVAL_MS);

    setTimeout(async () => {
      // Đặt lịch lần kế tiếp ngay khi đến mốc hiện tại.
      scheduleNext();

      try {
        await refreshActiveBottleneckFlows();
      } catch (err) {
        console.error("[Bottleneck] Lỗi đồng bộ:", err);
      }
    }, delay);
  }

  scheduleNext();
}

module.exports = {
  getMonitor,
  getMonitorByUser,
  getFlowStyleSMV,
  getFlowStyleInfo,
  getFlowStyleAccQtyStartCompelete,
  getFlowStyleOutput,
  getDefects,
  getWorkerQty,
  getFlowSemiFGoods,
  getFlowPlan,
  updateFlowPlan,
  getFlowPlanByUser,
  getFlowStyleBottleneck,
  subscribeBottleneck,
  startBottleneckScheduler,
};
