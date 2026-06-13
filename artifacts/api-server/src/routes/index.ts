import { Router, type IRouter } from "express";
import healthRouter from "./health";
import readingsRouter from "./readings";
import pricesRouter from "./prices";
import tanksRouter from "./tanks";
import dashboardRouter from "./dashboard";
import nozzleConfigRouter from "./nozzle-config";
import priceAlertsRouter from "./price-alerts";
import cashCollectionsRouter from "./cash-collections";

const router: IRouter = Router();

router.use(healthRouter);
router.use(readingsRouter);
router.use(pricesRouter);
router.use(tanksRouter);
router.use(dashboardRouter);
router.use(nozzleConfigRouter);
router.use(priceAlertsRouter);
router.use(cashCollectionsRouter);

export default router;
