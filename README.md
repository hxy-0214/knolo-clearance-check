# Which 8 mm pin fits?

A print shop changes the bore of a paper registration jig by **one micrometre**. The old drawing still has a perfectly good Knolo receipt. Should a replacement desk ship the same lot for the new drawing?

| Lot | Drawing A | Drawing B |
| --- | --- | --- |
| P17 | 12–28 µm · Pass | 13–29 µm · Recheck |
| P23 | 11–26 µm · Recheck | 12–27 µm · Pass |

**P23** is the only lot with guaranteed clearance on drawing B in this fictional dataset. [Download the offline worksheet](check.html?raw=true) and open it locally to switch revisions, compare all five lots and inspect the receipts. The worksheet displays recorded results. To verify them, run the commands below.

## Replay it

Use Node.js 20 or later and npm on a filesystem with hard links. Installation needs the npm registry or a warm cache. All checks after installation run locally, without an account, model or server connection.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run demo
```

The demo rebuilds three [V5 images](evidence/pins.json) from [seven source records](sources/). It starts the Knolo Model Context Protocol server over standard input and output, verifies the mounts, searches each one and calls `knolo_get` on the returned object at the same state root. It exports, verifies and cites seven new receipts, then replays the published set in a separate directory. **Receipt IDs and timestamps change. The image pins, returned object IDs and recovered facts must match.**

For a shorter check of the shipped images, bundles and [verifier output](evidence/checks.json), run `npm run check`. To inspect one lookup directly after installation, run

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/B.receipt.json --pack evidence/drawing-b.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/B.receipt.json --pack evidence/drawing-b.v5
```

## What the agent must check

1. **Use the requested revision.** Both drawings answer `JIG8`. Each has its own pin. The [replay](src/replay.mjs) binds the receipt to the requested image, query and object. The [order check](src/clearance.mjs) also requires the right part, revision, lot and unit. The demo explicitly refuses the valid A result on a B order.
2. **Carry the measurement bound.** P17 reads 7,994–7,998 µm with a bounded error of ±2 µm. Its possible diameters span 7,992–8,000 µm. Drawing B specifies a bore of 8,013–8,021 µm. The smallest gap is 8,013 − 8,000 = 13 µm. The largest is 8,021 − 7,992 = 29 µm.
3. **Compare the entire interval.** The allowed band is 12–28 µm inclusive. Full containment passes, partial overlap needs a recheck, disjoint intervals reject, and a missing measurement bound puts the decision on hold. Only independent worst-case diameter limits are modeled.

The receipts establish replay of the recorded retrieval and authorization. They cannot certify the measurements, choose the current drawing or establish physical suitability. This example uses invented data for teaching.

## Reuse

[Apache-2.0](LICENSE) covers the example, its records and generated packs. It follows the Knolo guides for [mounting](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [portable receipts](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md). The lockfile pins the challenge versions of Box, MCP and CLI.

AI disclosure for the [Knolo challenge](https://github.com/HiveForensics-AI/knolo-core/issues/294) — OpenAI Codex prepared the fictional example, implementation, verification and documentation with the account holder’s authorization. Gemini assisted with the worksheet layout.
