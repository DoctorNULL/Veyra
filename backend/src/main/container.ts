import type { Database as SqliteDatabase } from "better-sqlite3";
import { AuthenticationService } from "../authentication/authentication.service.js";
import { CategoryController } from "../controllers/category.controller.js";
import { AuthenticationController } from "../controllers/authentication.controller.js";
import { CookieController } from "../controllers/cookie.controller.js";
import { EnvironmentController } from "../controllers/environment.controller.js";
import { ExecuteController } from "../controllers/execute.controller.js";
import { ProjectController } from "../controllers/project.controller.js";
import { ReportController } from "../controllers/report.controller.js";
import { RequestController } from "../controllers/request.controller.js";
import { StressConfigController } from "../controllers/stressConfig.controller.js";
import { StressRunController } from "../controllers/stressRun.controller.js";
import { TestCaseController } from "../controllers/testCase.controller.js";
import { TestRunController } from "../controllers/testRun.controller.js";
import { VariableController } from "../controllers/variable.controller.js";
import { CookieService } from "../cookies/cookie.service.js";
import { ProjectRepository } from "../repositories/project.repository.js";
import { StressRunRepository } from "../repositories/stressRun.repository.js";
import { TestRunRepository } from "../repositories/testRun.repository.js";
import { CategoryService } from "../services/category.service.js";
import { EnvironmentService } from "../services/environment.service.js";
import { ExecuteService } from "../services/execute.service.js";
import { HttpExecutorService } from "../services/httpExecutor.service.js";
import { ProjectService } from "../services/project.service.js";
import { RequestService } from "../services/request.service.js";
import { StressConfigService } from "../services/stressConfig.service.js";
import { TestCaseService } from "../services/testCase.service.js";
import { VariableService } from "../services/variable.service.js";
import { ReportService } from "../reporting/report.service.js";
import { StressRunnerService } from "../stress/stressRunner.service.js";
import { TestRunnerService } from "../testing/testRunner.service.js";

/**
 * Composition root. Dependencies are constructed here and injected downward,
 * so services and repositories stay independently testable against temporary
 * directories rather than the real `projects/` folder.
 */
export interface Container {
  projectRepository: ProjectRepository;
  projectService: ProjectService;
  projectController: ProjectController;
  requestService: RequestService;
  requestController: RequestController;
  categoryService: CategoryService;
  categoryController: CategoryController;
  variableService: VariableService;
  variableController: VariableController;
  environmentService: EnvironmentService;
  environmentController: EnvironmentController;
  cookieService: CookieService;
  cookieController: CookieController;
  httpExecutorService: HttpExecutorService;
  authenticationService: AuthenticationService;
  authenticationController: AuthenticationController;
  executeService: ExecuteService;
  executeController: ExecuteController;
  testRunRepository: TestRunRepository;
  testCaseService: TestCaseService;
  testCaseController: TestCaseController;
  testRunnerService: TestRunnerService;
  testRunController: TestRunController;
  stressRunRepository: StressRunRepository;
  stressConfigService: StressConfigService;
  stressConfigController: StressConfigController;
  stressRunnerService: StressRunnerService;
  stressRunController: StressRunController;
  reportService: ReportService;
  reportController: ReportController;
}

export function createContainer(
  projectsDir: string,
  db: SqliteDatabase,
  reportsDir: string,
  verifyTlsDefault = true
): Container {
  const projectRepository = new ProjectRepository(projectsDir);
  const testRunRepository = new TestRunRepository(db);
  const stressRunRepository = new StressRunRepository(db);
  const reportService = new ReportService(projectRepository, testRunRepository, stressRunRepository, reportsDir);
  const reportController = new ReportController(reportService);

  const projectService = new ProjectService(
    projectRepository,
    testRunRepository,
    stressRunRepository,
    reportService,
    verifyTlsDefault
  );
  const projectController = new ProjectController(projectService);

  const requestService = new RequestService(projectRepository);
  const requestController = new RequestController(requestService);

  const categoryService = new CategoryService(projectRepository, testRunRepository);
  const categoryController = new CategoryController(categoryService);

  const variableService = new VariableService(projectRepository);
  const variableController = new VariableController(variableService);

  const environmentService = new EnvironmentService(projectRepository);
  const environmentController = new EnvironmentController(environmentService);

  const cookieService = new CookieService(projectRepository);
  const cookieController = new CookieController(cookieService);

  const httpExecutorService = new HttpExecutorService();
  const authenticationService = new AuthenticationService(
    projectRepository,
    httpExecutorService,
    variableService,
    cookieService
  );
  const authenticationController = new AuthenticationController(authenticationService);

  const executeService = new ExecuteService(
    projectRepository,
    httpExecutorService,
    variableService,
    authenticationService,
    cookieService
  );
  const executeController = new ExecuteController(executeService);

  const testCaseService = new TestCaseService(projectRepository);
  const testCaseController = new TestCaseController(testCaseService);

  const testRunnerService = new TestRunnerService(projectRepository, executeService, testRunRepository);
  const testRunController = new TestRunController(testRunnerService);

  const stressConfigService = new StressConfigService(projectRepository);
  const stressConfigController = new StressConfigController(stressConfigService);

  const stressRunnerService = new StressRunnerService(
    projectRepository,
    authenticationService,
    httpExecutorService,
    stressRunRepository
  );
  const stressRunController = new StressRunController(stressRunnerService);

  return {
    projectRepository,
    projectService,
    projectController,
    requestService,
    requestController,
    categoryService,
    categoryController,
    variableService,
    variableController,
    environmentService,
    environmentController,
    cookieService,
    cookieController,
    httpExecutorService,
    authenticationService,
    authenticationController,
    executeService,
    executeController,
    testRunRepository,
    testCaseService,
    testCaseController,
    testRunnerService,
    testRunController,
    stressRunRepository,
    stressConfigService,
    stressConfigController,
    stressRunnerService,
    stressRunController,
    reportService,
    reportController
  };
}
