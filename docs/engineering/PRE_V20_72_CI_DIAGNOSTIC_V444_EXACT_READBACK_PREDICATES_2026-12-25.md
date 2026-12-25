# PRE-V20.72.0 diagnostic — V444 exact pre-write readback predicates

Parent checkpoint: `f9079ab08dff6302e259ce3f8253d032eeb8bde396db3c676251e9f783dbdd79`

The prior CI diagnostic established that all nested JSON equalities for preferences, life-support history, technique loadout, territorial affiliations, qualifications and employment contracts returned true; the serialized employment and life-support values matched. Scalar fields displayed equal and derived lifespan exceeded age.

This diagnostic now records each exact predicate in the single V444 value-snapshot guard, plus the result of every text sanitizer. It is test-only and does not change any validator, write, rollback or authorization behavior. The next repair will target only the predicate proven true by the log.

Status: `EXACT_PREDICATE_DIAGNOSIS / CI_PENDING`.
