# Changelog

## [1.0.0-beta.2](https://github.com/DevJoaoLopes/toolseam/compare/v1.0.0-beta.1...v1.0.0-beta.2) (2026-12-21)


### Bug Fixes

* **core:** correct published beta installation guidance ([#113](https://github.com/DevJoaoLopes/toolseam/issues/113)) ([25b46d1](https://github.com/DevJoaoLopes/toolseam/commit/25b46d151c7ad69442a4bb7ff78f1f3fabb5839f))
* **core:** support bounded Zod 3 and Zod 4 tool contracts ([#120](https://github.com/DevJoaoLopes/toolseam/issues/120)) ([c9e1bc0](https://github.com/DevJoaoLopes/toolseam/commit/c9e1bc0145023f018c81a460d813d57f2e05a803))

## [1.0.0-beta.1](https://github.com/DevJoaoLopes/toolseam/compare/v0.1.0...v1.0.0-beta.1) (2026-12-17)


### ⚠ BREAKING CHANGES

* the packages are now @toolseam/core and @toolseam/mastra, the CLI binary is toolseam, the default manifest names are toolseam.provider.json and toolseam.consumer.json, and diagnostic codes use the SEAM- prefix (for example SEAM-TOOL-001). Numbering and behavior are unchanged.
* **core:** make aik check report trustworthy results ([#64](https://github.com/DevJoaoLopes/toolseam/issues/64))
* **core:** Manifest pairs that declare different `contextProfile` values now fail `aik check` with `AIK-CONTEXT-001` (exit 1). They previously passed.
* **core:** Provider manifests with a duplicate tool name, or with `parameters.type` not equal to `"object"`, now fail to parse (`aik check` exits 2). Previously those manifests were accepted.
* **core:** For backend tools, argument checks are covariant. If the UI reads a required argument that the provider marks optional, `aik check` now reports `AIK-INPUT-001`. Frontend tools keep contravariance.
* **core:** require Node.js 22.12 or later ([#42](https://github.com/DevJoaoLopes/toolseam/issues/42))

### Features

* add the Python tools-json exporter ([#109](https://github.com/DevJoaoLopes/toolseam/issues/109)) ([90dac58](https://github.com/DevJoaoLopes/toolseam/commit/90dac5882e18f0e32311ef14cad2ac56dff6dd20))
* **cli:** generate manifests from tool definition files ([#61](https://github.com/DevJoaoLopes/toolseam/issues/61)) ([4dbb85c](https://github.com/DevJoaoLopes/toolseam/commit/4dbb85c9a7f4b5109a83fbfc8b2110576d4d5064))
* **core:** add manifest builders ([#56](https://github.com/DevJoaoLopes/toolseam/issues/56)) ([097fa44](https://github.com/DevJoaoLopes/toolseam/commit/097fa44605ff69283d3a05bb68e1c90666adbffe))
* **core:** check nested result objects and array items ([#51](https://github.com/DevJoaoLopes/toolseam/issues/51)) ([2de9a48](https://github.com/DevJoaoLopes/toolseam/commit/2de9a4839a51315f667c2b7e84bcc4c31c4e1fe8))
* **core:** compare argument scalar types ([#52](https://github.com/DevJoaoLopes/toolseam/issues/52)) ([1d0702d](https://github.com/DevJoaoLopes/toolseam/commit/1d0702d18eb2930a5a5401375c1a90d0018b77f4))
* **core:** convert Standard JSON Schema to tool schemas ([#57](https://github.com/DevJoaoLopes/toolseam/issues/57)) ([86ca6cc](https://github.com/DevJoaoLopes/toolseam/commit/86ca6cc8831b4aaef0df73ce9d2f67acda320e40))
* **core:** detect return format mismatch ([#49](https://github.com/DevJoaoLopes/toolseam/issues/49)) ([10f9ed0](https://github.com/DevJoaoLopes/toolseam/commit/10f9ed071a75db583b035507e8c86f8875b3e61d))
* **core:** implement release pipeline, verification, and npm distribution ([#22](https://github.com/DevJoaoLopes/toolseam/issues/22)) ([748e1ad](https://github.com/DevJoaoLopes/toolseam/commit/748e1ad98ba93e6240f4d458accc685fe997bf8f))
* **core:** map AG-UI tools to contracts ([#58](https://github.com/DevJoaoLopes/toolseam/issues/58)) ([05e1487](https://github.com/DevJoaoLopes/toolseam/commit/05e14878fb3fcdf7c83ac1acc98590a4b769448a))
* **core:** publish provider and consumer manifest schemas ([#97](https://github.com/DevJoaoLopes/toolseam/issues/97)) ([602d223](https://github.com/DevJoaoLopes/toolseam/commit/602d223c1922e791804d0d04d043990b0ae1500e))
* **core:** read backend tool arguments covariantly ([#50](https://github.com/DevJoaoLopes/toolseam/issues/50)) ([a5aa0af](https://github.com/DevJoaoLopes/toolseam/commit/a5aa0af40b704b1b3ff8c44eb5c311baf6d47a48))
* **core:** report context profile mismatch as a diagnostic ([#54](https://github.com/DevJoaoLopes/toolseam/issues/54)) ([4f75eec](https://github.com/DevJoaoLopes/toolseam/commit/4f75eec1c11c250afb1aa6710867a3d3541ab560))
* **core:** require Node.js 22.12 or later ([#42](https://github.com/DevJoaoLopes/toolseam/issues/42)) ([1ae0056](https://github.com/DevJoaoLopes/toolseam/commit/1ae0056e3ef206e9dff364790b8639c930ac76f7))
* **core:** support const, $schema and draft 2020-12 annotations ([#55](https://github.com/DevJoaoLopes/toolseam/issues/55)) ([7b4cb8b](https://github.com/DevJoaoLopes/toolseam/commit/7b4cb8b322744bba7bfcf533319cb2aa025bb0c7))
* **mastra:** export provider manifests from Mastra agents ([#59](https://github.com/DevJoaoLopes/toolseam/issues/59)) ([50c4e70](https://github.com/DevJoaoLopes/toolseam/commit/50c4e702c0ad54df4abb38184d0ce7fbb3ee227c))
* **website:** configure vercel production workflows, deployment policy, and docs verification ([#24](https://github.com/DevJoaoLopes/toolseam/issues/24)) ([df17ee6](https://github.com/DevJoaoLopes/toolseam/commit/df17ee60fbf14bf30a2f7e8e692d7c1ad7861e81))


### Bug Fixes

* **core:** accept identical nullable result types ([#46](https://github.com/DevJoaoLopes/toolseam/issues/46)) ([c0b097a](https://github.com/DevJoaoLopes/toolseam/commit/c0b097a6319bcefd50deadedf6b3ca985b246ee9))
* **core:** make aik check report trustworthy results ([#64](https://github.com/DevJoaoLopes/toolseam/issues/64)) ([f79e83e](https://github.com/DevJoaoLopes/toolseam/commit/f79e83e286b8eec47152994034ea1f6d2e033635))
* **core:** reject duplicate tools and non-object parameters ([#48](https://github.com/DevJoaoLopes/toolseam/issues/48)) ([d6bbf36](https://github.com/DevJoaoLopes/toolseam/commit/d6bbf36a0ed4daf34f0256e292756c24b4ce7f0e))
* **core:** require result fields to be guaranteed by the provider ([#47](https://github.com/DevJoaoLopes/toolseam/issues/47)) ([4c2e8d1](https://github.com/DevJoaoLopes/toolseam/commit/4c2e8d1d373f0075ce45041fa8937e211b99341b))
* **release:** prepare Toolseam npm bootstrap ([#83](https://github.com/DevJoaoLopes/toolseam/issues/83)) ([7ae2d17](https://github.com/DevJoaoLopes/toolseam/commit/7ae2d17e6a00c5544f31e4f5f32e108f7bd2a837))


### Code Refactoring

* rename project to toolseam ([#74](https://github.com/DevJoaoLopes/toolseam/issues/74)) ([ad85bf5](https://github.com/DevJoaoLopes/toolseam/commit/ad85bf5d46c79d0c56f93f362c64aeb765e214d7))
