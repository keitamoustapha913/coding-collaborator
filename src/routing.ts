export type Profile = {
  model: "gpt-6.3-astra" | "gpt-6-luna";
  effort: "low" | "medium" | "high";
  reason: string;
};

type CatalogModel = {
  model: string;
  supportedReasoningEfforts: { reasoningEffort: string }[];
};

export function integrationWork(task: {
  origin?: string;
  integration?: unknown;
  prerequisites?: unknown[];
  tools?: string[];
  writes?: string[];
}) {
  const n = task.prerequisites?.length ?? 0;
  return (
    !!task.integration ||
    task.origin === "integration" ||
    n >= 2 ||
    (n > 0 && !!task.tools?.includes("browser"))
  );
}
// A read-only evidence comparison can follow completed work without
// owning the integration itself. Only the controller can establish that
// the observations are exact, current and from approved local checks.
export function evidenceTask(task: any) {
  if (
    !task ||
    task.origin !== "planned" ||
    task.id === "FINAL" ||
    task.specialistReview ||
    task.manualBrowser ||
    task.integration ||
    task.writes?.length !== 0 ||
    task.correction ||
    task.clarification ||
    task.failures ||
    task.escalations ||
    task.verifyAfter?.length ||
    task.acceptance?.linkedCases?.length ||
    task.acceptance?.regressions?.length ||
    task.acceptance?.procedure?.checkpoints?.length ||
    !task.acceptance?.change
  )
    return false;
  if (
    task.permissions?.some(
      (k: string) => k !== "workspace-write" && k !== "local-server",
    ) ||
    task.services?.some(
      (s: any) =>
        s.remote !== false ||
        !Array.isArray(s.credentials) ||
        s.credentials.length ||
        !Array.isArray(s.settings) ||
        s.settings.length,
    ) ||
    !task.tools?.length ||
    task.tools.some((x: string) => x !== "inventory" && !x.startsWith("cmd:"))
  )
    return false;
  return (
    !riskInOutcome(task) &&
    !specialistReview({
      ...task,
      permissions: [],
      services: [],
      prerequisites: [],
    })
  );
}

export function riskInOutcome(task: any) {
  // A note's storage scope (e.g. "session") is not a requirement.
  const notes = Array.isArray(task?.notes)
    ? task.notes.map((n: any) =>
        typeof n === "object" && n ? [n.text, n.reason] : n,
      )
    : task?.notes;
  const core = [
    task?.title,
    task?.action,
    task?.expected,
    task?.outcome?.text,
    task?.acceptance?.change,
    task?.acceptance?.preserve,
  ];
  const high =
    /\b(?:auth(?:entication|orization)?|access control|permissions?|roles?|credentials?|tokens?|passwords?|secrets?|privacy|personal data|payments?|billing|financial|security|medical|safety|delet(?:e|ion)|migration|concurrent|race condition|transaction|business rules?|ownership|unauthorized|privileges?)\b/i;
  // Do not treat an explicit absence of external credentials in setup
  // notes as a credential operation. Actual service grants are checked above.
  const setupNotes = JSON.stringify(notes ?? []).replace(
    /\b(?:without|no) external (?:(?:settings|configuration) (?:or|and) )?credentials\b/gi,
    "",
  );
  const identity =
    /\b(?:log[ -]?(?:in|out)|sign(?:ed)?[ -]?(?:in|out)|sessions?)\b/i;
  // File-scope audits inspect the actual changed paths separately. A
  // project-wide sign-in preservation note does not make an inventory
  // comparison an authentication test.
  const audit = task?.tools?.length === 1 && task.tools[0] === "inventory";
  return (
    high.test(
      JSON.stringify([...core, task?.instructions, task?.acceptance]),
    ) ||
    high.test(setupNotes) ||
    (!audit && identity.test(setupNotes)) ||
    identity.test(JSON.stringify(core))
  );
}

export function specialistReview(task: any) {
  return (
    task?.specialistReview === true ||
    task?.origin === "integration" ||
    integrationWork(task) ||
    task.permissions?.length > 0 ||
    task.services?.length > 0 ||
    task.writes?.length > 1 ||
    task.manualBrowser ||
    task.tools?.some((x: string) => x === "browser" || x.startsWith("mcp:")) ||
    (task.failures > 0 && !(task.failures === 1 && task.retryKey)) ||
    task.escalations > 0 ||
    /\b(?:auth(?:entication|orization)?|payments?|billing|permissions?|credentials?|privacy|secrets?|passwords?|deletion|migration|safety|medical|financial|security)\b/i.test(
      [
        task.title,
        task.outcome?.text,
        task.instructions,
        task.action,
        ...(task.writes ?? []),
      ].join(" "),
    )
  );
}
// Only relax the browser and integration flags for the first local proposal.
// Keep the usual sensitive work and access checks, including explicit overrides.
export function quickCandidate(task: any) {
  return (
    task?.origin === "planned" &&
    !!task.integration?.quick?.length &&
    !!task.acceptance?.change &&
    task.writes?.length === 1 &&
    !task.failures &&
    !task.escalations &&
    !task.correction &&
    !task.clarification &&
    !specialistReview({
      ...task,
      integration: undefined,
      prerequisites: [],
      tools: task.tools?.filter((x: string) => x !== "browser"),
    })
  );
}
export function profile(role: string, input: string): Profile {
  const astra = "gpt-6.3-astra",
    luna = "gpt-6-luna";
  if (role === "readback" || role === "planningGuide")
    return {
      model: luna,
      effort: "medium",
      reason: "Restate the current request",
    };
  if (role === "Discussing") {
    let prompt;
    try {
      prompt = JSON.parse(input).prompt;
    } catch {}
    if (
      typeof prompt === "string" &&
      prompt.length <= 160 &&
      !/\?|\b(?:unsure|maybe|instead|either|conflict|or|why|change|revise|depends)\b/i.test(
        prompt,
      )
    )
      return { model: luna, effort: "medium", reason: "Short clarification" };
    return { model: astra, effort: "low", reason: "Interactive discussion" };
  }
  let data;
  try {
    data = JSON.parse(input);
  } catch {}
  if (
    role === "planReplay" ||
    role === "planExamples" ||
    (role === "planner" && data?.repair && !data.rebuild)
  )
    return {
      model: luna,
      effort: "high",
      reason: "Bounded planning correction",
    };
  if (
    /^(Writing|Repairing) /.test(role) ||
    ["planner", "planReview", "planManager", "manager", "architect"].includes(
      role,
    )
  )
    return { model: astra, effort: "medium", reason: "Project-wide decisions" };
  const task = data?.task;
  if (
    role === "reviewer" &&
    data?.scriptDiagnosis === true &&
    data.diagnosisOnly === true &&
    !data.jobs &&
    !data.specialistReview &&
    !data.primaryFailed &&
    data.observation?.ok === false &&
    data.observation?.failedCases?.length
  )
    return {
      model: luna,
      effort: "high",
      reason: "Diagnose only an isolated test script failure",
    };
  if (
    role === "reviewer" &&
    (data?.jobs ?? [data]).some((j: any) => j?.evidenceOnly)
  ) {
    const eligible =
      !data?.specialistReview &&
      !data?.diagnosisOnly &&
      (data.jobs ?? [data]).every(
        (j: any) =>
          j.evidenceOnly === true &&
          j.localFirst === true &&
          !j.specialistReview &&
          !j.diagnosisOnly &&
          !j.incremental &&
          !j.proof &&
          !j.openIssue &&
          j.observation?.ok &&
          j.observation.exit === 0 &&
          evidenceTask(j.task),
      );
    return {
      model: eligible ? luna : astra,
      effort: "medium",
      reason: eligible
        ? "Check approved local evidence against a read-only outcome"
        : "Specialist review of mixed or disputed evidence",
    };
  }
  if (
    role === "reviewer" &&
    (data?.jobs ?? [data]).some(
      (j: any) =>
        j?.task?.id === "FINAL" ||
        j?.openIssue ||
        (!j?.proof && riskInOutcome(j?.task)),
    )
  )
    return {
      model: astra,
      effort: "medium",
      reason: "Sensitive, disputed or final outcome",
    };
  if (
    role === "reviewer" &&
    data?.proof &&
    data.incremental &&
    data.comparison?.reviewedPrerequisite &&
    task?.origin === "planned" &&
    !data.specialistReview
  )
    return {
      model: astra,
      effort: "low",
      reason: "Cross-check linked acceptance examples against a fresh replay",
    };
  if (
    role === "reviewer" &&
    data?.quickDiagnosis &&
    data.diagnosisOnly &&
    !data.specialistReview &&
    quickCandidate(task)
  )
    return {
      model: luna,
      effort: "high",
      reason: "Propose one local fix for an observed display mismatch",
    };
  if (role === "isolatedDiagnosis")
    return {
      model: luna,
      effort: "medium",
      reason: "One isolated regression, approved checks passed",
    };
  if (role === "validateRepair")
    return {
      model: luna,
      effort: "medium",
      reason: "Check one changed line against verified source",
    };
  if (role === "reviewer" && data?.linkedBrowser && data.diagnosisOnly)
    return {
      model: astra,
      effort: "medium",
      reason: "Linked browser diagnosis",
    };
  if (role === "draftCoverage")
    return {
      model: luna,
      effort: "medium",
      reason: "Check unexecuted final scenarios for missing observations",
    };
  if (role === "verificationMap")
    return {
      model: luna,
      effort: "medium",
      reason: "Bind missing verification examples",
    };
  if (role === "repairAdvice")
    return {
      model: astra,
      effort: "medium",
      reason: "Diagnose only and guide the Luna repair",
    };
  if (
    role === "verifier" &&
    (data?.originalRecovery ||
      (data?.originalCases && data?.previousFailure) ||
      data?.specialistRepair ||
      data?.repairGuidance ||
      task?.verificationRepair?.count >= 2)
  )
    return {
      model: luna,
      effort: "high",
      reason: "Resolve the specific verification issue with full context",
    };
  if (role === "regression" && data?.specialistReview)
    return {
      model: astra,
      effort: "medium",
      reason: "Resolve ambiguous regression example",
    };
  if (
    role === "verifier" &&
    (data?.caseFormatRepair || (data?.preflight && data?.repairTemplate))
  )
    return {
      model: luna,
      effort: "medium",
      reason: "Repair verification structure before execution",
    };
  if (role === "verifier" && data?.focusedRepair && data?.repairTemplate)
    return {
      model: luna,
      effort: "medium",
      reason: "Apply a reviewed verification correction",
    };
  if (
    role === "implementer" &&
    (data?.directRepair || task?.correction || task?.failures >= 2)
  )
    return {
      model: luna,
      effort: data?.directRepair ? "medium" : "high",
      reason: "Apply the reviewed correction with Luna",
    };
  if (role === "browserVerifier") {
    // A script reused for FINAL must cover both sets of acceptance criteria.
    // Keep interactive fallback tools on the routine profile unless correcting.
    if (
      task?.task?.includeForReplay &&
      !task.task.correction &&
      !task.correction
    )
      return {
        model: astra,
        effort: "medium",
        reason: "Design reusable final walkthrough",
      };
    if (
      task?.freshLocalObservations &&
      task.failures === 1 &&
      !task.escalations &&
      task.id !== "FINAL"
    )
      return {
        model: luna,
        effort: "high",
        reason: "Follow up on fresh controller observations",
      };
    const retry = task?.task?.correction || task?.correction;
    return retry
      ? { model: luna, effort: "high", reason: "Repair failed walkthrough" }
      : { model: luna, effort: "high", reason: "Prepare browser walkthrough" };
  }
  if (
    role === "regression" ||
    (role === "reviewer" &&
      data?.incremental &&
      !data.specialistReview &&
      data.task?.origin === "planned")
  )
    return {
      model: luna,
      effort: "medium",
      reason: "Scoped correction with approved checks",
    };
  if (role === "reviewer") {
    if (
      !data?.specialistReview &&
      !data?.diagnosisOnly &&
      (data?.jobs ?? [data]).every(
        (j: any) =>
          j?.localFirst === true &&
          !j.specialistReview &&
          j.task?.origin === "planned" &&
          !specialistReview({ ...j.task, permissions: [] }),
      )
    )
      return {
        model: luna,
        effort: "medium",
        reason: "Independent review of checked local observations",
      };
    const senior =
      data?.specialistReview ||
      (data?.diagnosisOnly && !data?.routineDiagnosis) ||
      (data?.jobs ?? [data]).some(
        (j: any) => !j?.task || specialistReview(j.task),
      );
    return senior
      ? {
          model: astra,
          effort: "medium",
          reason: "Sensitive, linked, uncertain or final review",
        }
      : {
          model: luna,
          effort: "medium",
          reason: data?.routineDiagnosis
            ? "Routine check diagnosis"
            : "Independent routine review",
        };
  }
  // The primary command, setup and per-example locations are supplied.
  // Reserve deeper reasoning for integration, diagnosis and retries.
  if (
    role === "verifier" &&
    !data.jobs &&
    task?.origin === "planned" &&
    data.isolateScenarios === true &&
    data.supplementFor?.runtime === "command" &&
    data.runnerBindings &&
    Array.isArray(data.requiredChecks) &&
    data.requiredChecks.length &&
    !data.repairTemplate &&
    !data.repairFeedback &&
    !task.correction &&
    !task.verificationIssue &&
    !task.clarification &&
    !task.failures &&
    !task.escalations &&
    !task.services?.length &&
    !task.permissions?.includes("external-network")
  )
    return {
      model: luna,
      effort: "medium",
      reason: "Author isolated cases from approved runner and coverage map",
    };
  if (data?.jobs?.length)
    return {
      model: luna,
      effort:
        role !== "analyst" &&
        data.jobs.some(
          (j: any) =>
            j.task?.feature &&
            (j.task?.writes?.length > 1 ||
              j.task?.prerequisites?.length ||
              j.task?.services?.length ||
              JSON.stringify(j).length > 16000),
        )
          ? "high"
          : "medium",
      reason: "Independent modules with approved briefs",
    };
  if (!task)
    return { model: luna, effort: "medium", reason: "Project inventory" };
  if (role === "analyst")
    return {
      model: luna,
      effort:
        integrationWork(task) && (!task.integration || task.correction)
          ? "high"
          : "medium",
      reason: "Investigate current sources",
    };
  if (integrationWork(task) && role === "implementer")
    return {
      model: luna,
      effort: task.correction ? "high" : "medium",
      reason: "Apply the integration brief",
    };
  if (
    role !== "verifier" &&
    (task.failures >= 2 || (task.escalations > 0 && task.correction))
  )
    return {
      model: astra,
      effort: "medium",
      reason: "Repeated failure or manager escalation",
    };
  const complex =
    task.origin === "integration" ||
    task.correction ||
    task.clarification ||
    task.writes?.length > 1 ||
    task.prerequisites?.length > 0 ||
    task.tools?.includes("browser") ||
    task.services?.length > 0 ||
    input.length > 16000;
  const reason = complex
    ? "Linked work, correction or integration"
    : "Scoped task";

  return { model: luna, effort: complex ? "high" : "medium", reason };
}

export function supported(models: CatalogModel[], route: Profile) {
  return models.some(
    (m) =>
      m.model === route.model &&
      m.supportedReasoningEfforts.some(
        (e) => e.reasoningEffort === route.effort,
      ),
  );
}

// One catalog per CLI process. Never change the user's Codex configuration.
let catalog: CatalogModel[] | undefined;
export async function selection(
  request: (method: string, params: object) => Promise<any>,
  role: string,
  input: string,
) {
  if (process.env.DELIBERATOR_ROUTING === "configured") return;
  if (!catalog) {
    const models: CatalogModel[] = [];
    let cursor;
    try {
      do {
        const page = await request("model/list", { cursor });
        models.push(...page.data);
        cursor = page.nextCursor;
      } while (cursor);
      catalog = models;
    } catch {
      return;
    }
  }
  const route = profile(role, input);
  if (supported(catalog, route)) return route;
}
