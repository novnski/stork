import { describe, expect, it } from "vite-plus/test";
import type { EnvironmentProject } from "@novnski/client-runtime/state/models";
import type { EnvironmentConnectionPhase } from "@novnski/client-runtime/connection";
import { EnvironmentId } from "@novnski/contracts/baseSchemas";
import { pullRequestFallbackEnvironment } from "./pullRequestEnvironmentFallback";

const project = (environmentId: string, id: string, canonicalKey: string) =>
  ({
    environmentId,
    id,
    repositoryIdentity: { canonicalKey },
  }) as unknown as EnvironmentProject;

const projects = [
  project("laptop", "acvila", "github.com/novnski/acvila"),
  project("desktop", "other", "github.com/novnski/other"),
  project("server", "acvila-copy", "github.com/novnski/acvila"),
];
const target = {
  environmentId: "laptop",
  projectId: "acvila",
  repository: "novnski/acvila",
  host: "github.com",
};
const environment = (
  environmentId: string,
  connectionState: EnvironmentConnectionPhase = "connected",
  isEnabled = true,
) => ({ environmentId: EnvironmentId.make(environmentId), connectionState, isEnabled });

describe("pullRequestFallbackEnvironment", () => {
  it("moves to a connected copy of the repository when the original is down", () => {
    expect(
      pullRequestFallbackEnvironment(target, projects, [
        environment("desktop"),
        environment("server"),
      ]),
    ).toEqual({ environmentId: "server", projectId: "acvila-copy" });
  });

  it("stays put while the original is connected or nothing else holds the repository", () => {
    expect(
      pullRequestFallbackEnvironment(target, projects, [
        environment("laptop"),
        environment("server"),
      ]),
    ).toBe(null);
    expect(pullRequestFallbackEnvironment(target, projects, [environment("desktop")])).toBe(null);
  });
});
