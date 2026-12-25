# PRE-V20.72.0 / PRE-10 / V464 — salary quotation policy

## Scope
The stage expansion requires a salary within a profession range based on the interview result. This unit defines a pure, deterministic V1 quotation policy only. It is not the negotiation UI or a hire/contract operation.

## Policy
- The existing job opening annualSalary is the base. A proposed band of 80–120% of base is used pending full workflow integration.
- A completed passed round's composite score (0–100) selects a point in the band. No failed or preview-only result is accepted. Round numbers are restricted to 1–7.
- Integer annual currency units, safe-integer bounds, no mutations. The caller must bind the quote to the actual opening, authoritative result, and explicit finish decision before any persistence or contract action.
- The policy does not transfer money, hire, change faction membership, modify relationships, or bypass C-layer approval.

## Verification
Blocking CI step and compiled unit tests cover bounds, monotonicity, zero salary, safe integer limits, invalid scores, invalid rounds and failed/preview results.

## Status
IMPLEMENTED / CI_PENDING / PRE10_PARTIAL. Remaining: authoritative per-opening quote binding, persistence and readback, negotiation/contract workflow, and remaining PRE-10 requirements. No stage completion claim.
