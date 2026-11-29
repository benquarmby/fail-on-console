import {ConsoleMethod} from "./ConsoleMethod";
import {FormatLike} from "./FormatLike";
import {MethodCaptor} from "./MethodCaptor";
import {currentAllowList} from "./currentAllowList";
import {currentCalls} from "./currentCalls";

export function captureConsole(method: ConsoleMethod, format: FormatLike): MethodCaptor {
    const originalDescriptor = Object.getOwnPropertyDescriptor(console, method);

    function consoleOverride(...args: any[]) {
        let value: string;

        if (method === "assert") {
            const [condition, ...data] = args;

            if (condition) {
                // Passing assertion, nothing would be logged.
                return;
            }

            value = data.length ? `Assertion failed: ${format(...data)}` : "Assertion failed";
        } else {
            value = format(...args);
        }

        if (currentAllowList.isConsoleAllowed(method, value)) {
            return;
        }

        const message = [
            `Expected test not to call console.${method}().`,
            `"${value}"`,
            `If expected, use allowConsole("${method}", ...) to add an exception.`
        ];
        const error = new Error(message.join("\n\n"));
        Error.captureStackTrace?.(error, consoleOverride);

        currentCalls.register(error);
    }

    return {
        capture() {
            console[method] = consoleOverride;
        },

        release() {
            if (originalDescriptor) {
                Object.defineProperty(console, method, originalDescriptor);
            } else {
                // If there was no "own" descriptor, the method lives on the
                // prototype. Remove the instance override.
                Reflect.deleteProperty(console, method);
            }
        }
    };
}
