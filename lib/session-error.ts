interface ApiError {
  code?: string;
  type?: string;
}

export class SessionError extends Error {
  constructor(message: string, readonly showBilling = false) {
    super(message);
  }

  static fromApi(error?: ApiError, status?: number) {
    if (error?.code === "credit_balance_exhausted") {
      return new SessionError(
        "Your OpenAI account is out of API credits. Add credits, then start the session again.",
        true,
      );
    }
    if (error?.type === "insufficient_quota" || error?.code === "insufficient_quota") {
      return new SessionError(
        "Your OpenAI API quota has been reached. Check your balance and usage limits before trying again.",
        true,
      );
    }
    if (status === 429 || error?.code === "rate_limit_exceeded") {
      return new SessionError("Too many requests. Wait a moment and try again.");
    }
    return new SessionError("OpenAI couldn't process the request. Please try again.");
  }

  static async fromResponse(response: Response) {
    const body = await response.json().catch(() => null);
    return SessionError.fromApi(body?.error, response.status);
  }
}
