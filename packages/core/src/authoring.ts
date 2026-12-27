/*
 * What an author's tools run and no form does (0217): checking a document's expressions, finding
 * the paths its rules read that no field provides, and running its examples — what the builders,
 * the MCP server and a server's publish ask of a document before anybody fills it in. An entry of
 * its own, as the renderers' words and a summary of responses are, because every form loads the
 * engine's barrel and none of these is anything a form calls.
 */
export { callVersionErrors } from './call-versions.js'
export { expressionProblems, MIXED_NUMERIC_LITERAL_EXAMPLE } from './expression-problems.js'
export type { ExpressionProblem } from './expression-problems.js'
export { checksThatPass, runScenarios } from './scenarios.js'
export type { FailureAbout, Scenario, ScenarioFailure, ScenarioOptions, ScenarioResult } from './scenarios.js'
export { misshapenTemporalLiterals } from './temporal-literals.js'
export type { MisshapenTemporalLiteral } from './temporal-literals.js'
export { crossWidthComparisons } from './temporal-widths.js'
export type { CrossWidthComparison } from './temporal-widths.js'
export { inModel, rowScopeOf } from './row-reads.js'
export { requiredContainers } from './required-containers.js'
export type { RequiredContainer } from './required-containers.js'
export { rulePatterns } from './rule-patterns.js'
export type { RulePattern } from './rule-patterns.js'
export { unknownReferences } from './unknown-paths.js'
export type { UnknownReference } from './unknown-paths.js'
