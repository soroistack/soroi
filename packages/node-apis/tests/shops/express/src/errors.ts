export class ShopError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export class NotFoundError extends ShopError {
  constructor(what: string) {
    super(404, `${what} was not found.`);
  }
}
