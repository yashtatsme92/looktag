export function parseArgs(args) {
  const [command = ""] = args;
  const options = {};
  for (let index = 1; index < args.length; index += 1) {
    const key = args[index];
    if (!key?.startsWith("--")) throw new Error(`Unexpected argument: ${key}`);
    const name = key.slice(2);
    if (name === "apply" || name === "open") {
      options[name] = true;
      continue;
    }
    const value = args[++index];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for --${name}`);
    if (name === "piece") (options.pieces ??= []).push(JSON.parse(value));
    else options[name] = value;
  }
  if (options.open && options.email !== undefined) throw new Error("--open and --email can't be used together");
  return { command, options };
}
