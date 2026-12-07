import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import meRouter from "./me";
import dashboardRouter from "./dashboard";
import casesRouter from "./cases";
import accountsRouter from "./accounts";
import transactionsRouter from "./transactions";
import reconciliationRouter from "./reconciliation";
import schedulesRouter from "./schedules";
import propertyRouter from "./property";
import queriesRouter from "./queries";
import documentsRouter from "./documents";
import legalRouter from "./legal";
import kanoonRouter from "./kanoon";
import assistantRouter from "./assistant";
import reportsRouter from "./reports";
import storageRouter from "./storage";
import incomeTaxRouter from "./incomeTax";
import billingRouter from "./billing";
import { briefsAdminRouter, briefsPublicRouter } from "./briefs";
import { requireUser } from "../lib/access";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
// The home page is public: the latest-judgment feed is read before sign-in.
router.use(briefsPublicRouter);
// Everything below requires a signed-in user.
router.use(requireUser);
router.use(meRouter);
router.use(dashboardRouter);
router.use(casesRouter);
router.use(accountsRouter);
router.use(transactionsRouter);
router.use(reconciliationRouter);
router.use(schedulesRouter);
router.use(propertyRouter);
router.use(queriesRouter);
router.use(documentsRouter);
router.use(legalRouter);
router.use(kanoonRouter);
router.use(assistantRouter);
router.use(reportsRouter);
router.use(incomeTaxRouter);
router.use(billingRouter);
router.use(briefsAdminRouter);
router.use(storageRouter);

export default router;
