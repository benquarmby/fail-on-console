// Simple error collection that tracks chronological call order across monitored
// console methods and stream writes.
const errors: Error[] = [];

export const currentCalls = {
    register(error: Error) {
        errors.push(error);
    },

    reset() {
        errors.length = 0;
    },

    first() {
        return errors[0];
    }
};
