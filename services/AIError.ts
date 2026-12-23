/**
 * Custom error class for handling all AI-related errors consistently.
 * This allows for more specific error handling and reporting throughout the application.
 */
export class AIError extends Error {
    constructor(message: string, public originalError?: any) {
        super(message);
        this.name = 'AIError';
    }
}
