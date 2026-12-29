export class DurationParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DurationParseError";
  }
}

const UNIT_SECONDS: Record<string, number> = {
  ms: 1 / 1000,
  s: 1,
  m: 60,
  h: 60 * 60,
  d: 24 * 60 * 60,
  w: 7 * 24 * 60 * 60,
};

const MAX_SECONDS = 253402300799;

export const parseDurationSeconds = (duration: string): number => {
  const trimmed = duration.trim();
  if (!trimmed) {
    throw new DurationParseError("Duration must not be empty");
  }

  const match = /^([1-9]\d*)(ms|s|m|h|d|w)$/i.exec(trimmed);
  if (!match) {
    throw new DurationParseError(
      "Duration must use a positive whole number with one of: ms, s, m, h, d, w",
    );
  }

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  if (!Number.isSafeInteger(amount)) {
    throw new DurationParseError("Duration value exceeds safe numeric limits");
  }

  let seconds: number;
  if (unit === "ms") {
    if (amount < 1000) {
      throw new DurationParseError("Sub-second durations are not supported");
    }
    if (amount % 1000 !== 0) {
      throw new DurationParseError("Millisecond durations must resolve to whole seconds");
    }
    seconds = amount / 1000;
  } else {
    seconds = amount * UNIT_SECONDS[unit];
  }

  if (!Number.isSafeInteger(seconds) || seconds <= 0) {
    throw new DurationParseError("Duration must be a positive whole number of seconds");
  }
  if (seconds > MAX_SECONDS) {
    throw new DurationParseError("Duration exceeds the supported date calculation limit");
  }
  if (!Number.isFinite(seconds * 1000) || !Number.isSafeInteger(seconds * 1000)) {
    throw new DurationParseError("Duration milliseconds exceed safe numeric limits");
  }

  return seconds;
};

export const durationSecondsToMilliseconds = (seconds: number): number => {
  if (!Number.isSafeInteger(seconds) || seconds <= 0) {
    throw new DurationParseError("Duration seconds must be a positive safe integer");
  }
  const milliseconds = seconds * 1000;
  if (!Number.isSafeInteger(milliseconds)) {
    throw new DurationParseError("Duration milliseconds exceed safe numeric limits");
  }
  return milliseconds;
};
