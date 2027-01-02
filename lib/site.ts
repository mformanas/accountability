/**
 * Which of the two sites this copy is (Jan 2, Manas's call): the real app, built from the main branch, or the test
 * site, built from the test branch at <base>/test/ on sample data only. Set at build time (.github/workflows/pages.yml),
 * so the real build carries no demo mode at all and the test build can never reach the Sheet.
 */
export const IS_TEST = process.env.NEXT_PUBLIC_SITE === "test";
