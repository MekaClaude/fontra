export class RemoteError extends Error {
  constructor(message) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class VariationError extends Error {
  constructor(message) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class VersionError extends Error {
  constructor(message, key, args = []) {
    super(message);
    this.name = "VersionError";
    this.key = key;
    this.arguments = args;
  }
}
