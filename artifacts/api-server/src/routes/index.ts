import { Router, type IRouter } from "express";
import healthRouter from "./health";
import readingsRouter from "./readings";
import pricesRouter from "./prices";
import tanksRouter from "./tanks";
import dashboardRouter from "./dashboard";

const router: IRouter = Router();

router.use(healthRouter);
router.use(readingsRouter);
router.use(pricesRouter);
router.use(tanksRouter);
router.use(dashboardRouter);

export default router;
