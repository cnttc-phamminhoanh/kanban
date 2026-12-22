const service = require("../services/monitor.service");

async function getFlowStyleSMV(req, res, next) {
  try {
    const data = await service.getFlowStyleSMV();

    res.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getFlowStyleInfo(req, res, next) {
  try {
    const data = await service.getFlowStyleInfo();

    res.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getFlowStyleAccQtyStartCompelete(req, res, next) {
  try {
    const data = await service.getFlowStyleAccQtyStartCompelete();

    res.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getFlowStyleOutput(req, res, next) {
  try {
    const data = await service.getFlowStyleOutput();

    res.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getDefects(req, res, next) {
  try {
    const data = await service.getDefects();

    res.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getWorkerQty(req, res, next) {
  try {
    const data = await service.getWorkerQty();

    res.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getMonitor(req, res, next) {
  try {
    const data = await service.getMonitor();

    res.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getMonitorByUser(req, res, next) {
  try {
    const user = req.user;

    const data = await service.getMonitorByUser(user);

    res.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getFlowDashBoard(req, res, next) {
  try {
    const flow = req.query.flow;

    if (req.query.includeBottleneck === "1") {
      if (typeof flow !== "string" || !flow.trim()) {
        return res.status(400).json({
          success: false,
          message: "Flow is required",
        });
      }

      const result = service.getFlowStyleBottleneck(flow);

      res.set("Cache-Control", "no-store");

      // Dữ liệu ban đầu đang được BE lấy sau khi FE kết nối SSE.
      if (!result) {
        return res.status(202).json({
          success: true,
          ready: false,
          count: 0,
          updatedAt: null,
          data: [],
        });
      }

      return res.json({
        success: true,
        ready: true,
        count: result.data.length,
        updatedAt: result.updatedAt,
        data: result.data,
      });
    }

    const [
      infoData,
      smvData,
      accQtyStartCompeleteData,
      outputData,
      defectsData,
      workersData,
    ] = await Promise.all([
      service.getFlowStyleInfo(flow),
      service.getFlowStyleSMV(flow),
      service.getFlowStyleAccQtyStartCompelete(flow),
      service.getFlowStyleOutput(flow),
      service.getDefects(flow),
      service.getWorkerQty(flow),
    ]);

    res.json({
      infoData,
      smvData,
      accQtyStartCompeleteData,
      outputData,
      defectsData,
      workersData,
    });
  } catch (err) {
    next(err);
  }
}

async function getFlowSemiFGoods(req, res, next) {
  try {
    const flow = req.query.flow;

    const data = await service.getFlowSemiFGoods(flow);

    res.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getFlowPlan(req, res, next) {
  try {
    const data = await service.getFlowPlan();

    res.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getFlowPlanByUser(req, res, next) {
  try {
    const user = req.user;

    const data = await service.getFlowPlanByUser(user);

    res.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function updateFlowPlan(req, res, next) {
  try {
    const { igm_dept, worker_at, break_time_fr, break_time_to } = req.body;

    await service.updateFlowPlan({
      igm_dept,
      worker_at,
      break_time_fr,
      break_time_to,
    });

    res.json({
      success: true,
      message: "Updated successfully",
    });
  } catch (err) {
    next(err);
  }
}

function streamBottleneck(req, res, next) {
  try {
    const flow =
      typeof req.query.flow === "string"
        ? req.query.flow.trim()
        : "";

    if (!flow) {
      return res.status(400).json({
        success: false,
        message: "Flow is required",
      });
    }

    res.status(200);
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    });

    if (typeof res.flushHeaders === "function") {
      res.flushHeaders();
    }

    // Giữ kết nối mở qua proxy.
    res.write(": connected\n\n");

    const unsubscribe = service.subscribeBottleneck(flow, (result) => {
      res.write(
        `event: bottleneck-updated\ndata: ${JSON.stringify({
          flow: result.flow,
          updatedAt: result.updatedAt,
        })}\n\n`
      );
    });

    const heartbeat = setInterval(() => {
      res.write(": heartbeat\n\n");
    }, 25000);

    res.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getMonitor,
  getFlowStyleSMV,
  getFlowStyleInfo,
  getFlowStyleAccQtyStartCompelete,
  getFlowStyleOutput,
  getDefects,
  getWorkerQty,
  getFlowDashBoard,
  getFlowSemiFGoods,
  getFlowPlan,
  updateFlowPlan,
  getMonitorByUser,
  getFlowPlanByUser,
  streamBottleneck,
};
