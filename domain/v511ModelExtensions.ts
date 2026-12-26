import type { ProfessionCourseCompletionReceiptV1 } from './professionCourseCompletionLedger';

declare module '../types' {
  interface Character {
    /** Immutable PRE-09 course-completion receipts; separate from skills, book study and qualification credentials. */
    professionCourseCompletionReceipts?: ProfessionCourseCompletionReceiptV1[];
  }
}
