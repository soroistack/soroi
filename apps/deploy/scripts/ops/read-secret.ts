import { createInterface } from "node:readline/promises";

// Reads a secret from the named env variable, or asks for it on the terminal without echo.
export async function readSecret(envName: string, prompt: string) {
  const fromEnv = process.env[envName];
  if (fromEnv) return fromEnv;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const output = rl as unknown as { _writeToOutput: (text: string) => void };
  const write = output._writeToOutput.bind(rl);
  let muted = false;
  output._writeToOutput = (text) => {
    if (!muted) write(text);
  };
  const answer = rl.question(prompt);
  muted = true;
  const value = await answer;
  rl.close();
  process.stdout.write("\n");
  return value.trim();
}
