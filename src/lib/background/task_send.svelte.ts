// The popup gives its changes to the service worker, and learns the real ids from the answers.
import { RefusedError } from '$lib/api_request';
import type { Task, TaskAnswer, TaskDone } from './task';

let ids_real = $state.raw<Record<string, string>>({});
let requests: Promise<unknown>[] = [];

/** The id from the API, as soon as it is known. */
export const id_real = (id: string) => ids_real[id] ?? id;

/** The service worker runs the tasks in this sequence, also if the popup closes now. */
export async function tasks_send(tasks: Task[]): Promise<TaskDone[]> {
    // All at once: the popup can close before the first answer.
    const request = Promise.all(tasks.map(task_send));
    requests = [...requests, request];
    try {
        return await request;
    } finally {
        requests = requests.filter((other) => other !== request);
    }
}

async function task_send(task: Task): Promise<TaskDone> {
    const answer = await chrome.runtime.sendMessage<Task, TaskAnswer | undefined>(task);
    if (answer === undefined) throw new Error('The service worker gave no answer');
    if ('error' in answer) throw new RefusedError(answer.error);
    ids_real = { ...ids_real, ...answer.done.ids };
    return answer.done;
}

/** Resolves when the API answered all changes so far. Data from before that time can be old. */
export async function tasks_settled() {
    await Promise.allSettled(requests);
}
