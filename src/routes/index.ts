import { Router, type IRouter } from "express";
import healthRouter from "./health";
import dashboardRouter from "./dashboard";
import customersRouter from "./customers";
import ordersRouter from "./orders";
import segmentsRouter from "./segments";
import campaignsRouter from "./campaigns";
import analyticsRouter from "./analytics";
import aiRouter from "./ai";
import channelsRouter from "./channels";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/dashboard", dashboardRouter);
router.use("/customers", customersRouter);
router.use("/orders", ordersRouter);
router.use("/segments", segmentsRouter);
router.use("/campaigns", campaignsRouter);
router.use("/analytics", analyticsRouter);
router.use("/ai", aiRouter);
router.use("/channels", channelsRouter);

export default router;
