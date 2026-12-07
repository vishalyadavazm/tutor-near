export const paperFiles = [
  "ssc-pre-cgl-tier-1.json",
  "ssc-pre-cgl-tier-1-set-2.json",
  "ssc-pre-cgl-tier-1-set-3.json",
  "ssc-pre-cgl-tier-1-set-4.json",
];

export function parsePaperOptions(args) {
  const options = {
    set: 1,
    all: false,
    list: false,
    help: false,
    dryRun: false,
    resumeId: undefined,
  };
  let explicitSet = false;
  for (let i = 0; i < args.length; i += 1) {
    switch (args[i]) {
      case "--set":
        options.set = Number(args[++i]);
        explicitSet = true;
        if (
          !Number.isSafeInteger(options.set) ||
          options.set < 1 ||
          options.set > paperFiles.length
        )
          throw new Error(
            `Choose a paper with --set 1 to ${paperFiles.length}.`,
          );
        break;
      case "--resume-id":
        options.resumeId = Number(args[++i]);
        if (!Number.isSafeInteger(options.resumeId) || options.resumeId < 1)
          throw new Error("Provide a positive draft ID after --resume-id.");
        break;
      case "--all":
        options.all = true;
        break;
      case "--list":
        options.list = true;
        break;
      case "--help":
        options.help = true;
        break;
      case "--dry-run":
        options.dryRun = true;
        break;
      default:
        throw new Error(
          "Unsupported argument. Use --help. Credentials must not be passed as arguments.",
        );
    }
  }
  if (options.all && (explicitSet || options.resumeId))
    throw new Error(
      "Use --all on its own, or select one paper with --set and optionally --resume-id.",
    );
  return options;
}
