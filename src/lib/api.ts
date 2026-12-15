import { InputError, NotFoundError, type Board } from './board';

const MAX_JSON_LENGTH = 100_000;

export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_JSON_LENGTH) throw new InputError('The request is too large.');
  try {
    return JSON.parse(text);
  } catch {
    throw new InputError('Invalid request.');
  }
}

/** Runs an API action and answers with the new board, or with an error message the page can show. */
export async function respond(action: () => Promise<Board>): Promise<Response> {
  try {
    return Response.json({ board: await action() });
  } catch (error) {
    if (error instanceof InputError) return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof NotFoundError) return Response.json({ error: error.message }, { status: 404 });
    console.error(error);
    return Response.json({ error: 'Something went wrong. Nothing was saved, so please try again.' }, { status: 500 });
  }
}
