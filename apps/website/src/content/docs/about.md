---
title: About Toolseam
description: What Toolseam checks, where it runs, and how the open-source project is maintained.
pagefind: false
prev: false
next: false
---

Toolseam is an MIT-licensed open-source project for teams building AI agents and the interfaces that execute their tools or render tool results. The CLI compares two generated JSON manifests. One records what the agent provides and the other records what its UI expects. Running the comparison in CI can catch a renamed result field, a newly required argument, or a change to a tool's execution side or approval flag before either side deploys.

Toolseam runs on a developer machine or a team's CI runner. Its results cover the manifests supplied to the check and the [supported contract comparisons](/docs/guarantees-and-limits/). Keep application tests for the behavior of your running agent and interface.

[João Victor Lopes](https://github.com/DevJoaoLopes) publishes the project in the [Toolseam repository](https://github.com/DevJoaoLopes/toolseam). Browse the [releases](https://github.com/DevJoaoLopes/toolseam/releases), follow the [project contact routes](/contact/), or read the [privacy information](/privacy/).
