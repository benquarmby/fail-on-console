import {currentAllowList} from "./currentAllowList";
import {currentCalls} from "./currentCalls";
import {MethodCaptor} from "./MethodCaptor";
import {ProcessStream} from "./ProcessStream";

type WriteCallback = (err?: Error | null) => void;

const stubCaptor: MethodCaptor = {
    capture() {},
    release() {
        return [];
    }
};

function chunkToString(chunk: unknown, encoding: BufferEncoding = "utf8"): string {
    if (typeof chunk === "string") {
        return chunk;
    }

    if (ArrayBuffer.isView(chunk)) {
        if (Buffer.isBuffer(chunk)) {
            return chunk.toString(encoding);
        }

        const intArray = new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);

        return new TextDecoder(encoding).decode(intArray);
    }

    // Deliberately pass unknown values to Buffer.from so invalid inputs throw
    // ERR_INVALID_ARG_TYPE. This is the same behavior as WriteStream#write().
    const anyChunk: any = chunk;

    return Buffer.from(anyChunk).toString(encoding);
}

export function captureStream(streamName: ProcessStream): MethodCaptor {
    const stream = globalThis.process?.[streamName];

    if (!stream) {
        return stubCaptor;
    }

    const originalDescriptor = Object.getOwnPropertyDescriptor(stream, "write");

    function streamOverride(chunk: Uint8Array | string, cb?: WriteCallback): boolean;
    function streamOverride(chunk: Uint8Array | string, encoding?: BufferEncoding, cb?: WriteCallback): boolean;
    function streamOverride(
        chunk: Uint8Array | string,
        encoding?: BufferEncoding | WriteCallback,
        cb?: WriteCallback
    ): boolean {
        if (typeof encoding === "function") {
            cb = encoding;
            encoding = undefined;
        }

        const value = chunkToString(chunk, encoding);

        if (!currentAllowList.isStreamAllowed(streamName, value)) {
            const message = [
                `Expected test not to write to process.${streamName}.`,
                `"${value}"`,
                `If expected, use allowStream("${streamName}", ...) to add an exception.`
            ];
            const error = new Error(message.join("\n\n"));
            Error.captureStackTrace?.(error, streamOverride);

            currentCalls.register(error);
        }

        cb?.();

        return true;
    }

    return {
        capture() {
            stream.write = streamOverride;
        },

        release() {
            if (originalDescriptor) {
                Object.defineProperty(stream, "write", originalDescriptor);
            } else {
                // If there was no "own" descriptor, the method lives on the
                // prototype. Remove the instance override.
                Reflect.deleteProperty(stream, "write");
            }
        }
    };
}
