# PRE-09/V491 — Job Profile Vacancy Activation Domain Contract

## Unit identity
- Unit: PRE-09/V491
- Parent: 849afab9e74ac2574a20c32e1a9042d6d273f0202caac41844a02a148ddf3449
- Branch: feature/pre-01-02-technique-progression

## Delivered
- Adds an append-only activate history transition. A Job Profile can move from draft or proposed to active only through the explicit vacancy activation operation; generic editor update cannot change lifecycle or mutate an active profile.
- Activation records include faction ID, opening ID, exact source and activated profile versions, the vacancy's prior exact profile reference, opening snapshot fingerprint, activating Character/system actor and world-hour timestamp.
- Library history validation checks that activation is the only draft/proposed-to-active transition, the activated definition differs only in lifecycle/version, and evidence exactly matches the source and destination versions.
- Activation requires the owning Profession Definition snapshot to be the current non-retired version and the Job Profile ID to remain declared by that Profession.

## Preserved boundaries
This unit adds the domain activation contract only. It does not change hiring, salary, vacancy capacity, skill or five-tier position checks; it does not create an employment contract or membership/enrollment record.

## Verification
Adds test:v491-profession-job-profile-vacancy-activation for append-only transition evidence, exact vacancy version pin, current Profession snapshot, stale-version rejection, generic lifecycle-change prohibition, active-profile immutability and forged-evidence rejection.
