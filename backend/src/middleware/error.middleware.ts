import type {
  ErrorRequestHandler,
  Request,
  RequestHandler,
} from "express";

export interface ApiError extends Error {
  statusCode?: number;
  code?: string;
}

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    success: false,
    code: "ROUTE_NOT_FOUND",
    message: `Route ${req.method} ${req.originalUrl} was not found`,
  });
};

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const apiError = error as ApiError;
  if (
    apiError.name === "MulterError" ||
    apiError.message === "UNSUPPORTED_ATTACHMENT_TYPE"
  ) {
    res.status(400).json({
      success: false,
      code:
        apiError.message === "UNSUPPORTED_ATTACHMENT_TYPE"
          ? "ATTACHMENT_TYPE_NOT_ALLOWED"
          : "INVALID_MULTIPART_UPLOAD",
      message:
        apiError.message === "UNSUPPORTED_ATTACHMENT_TYPE"
          ? "Attachment type is not allowed"
          : "Invalid or oversized multipart upload",
    });
    return;
  }
  const statusCode =
    typeof apiError.statusCode === "number"
      ? apiError.statusCode
      : 500;
  const code =
    statusCode >= 500
      ? "INTERNAL_SERVER_ERROR"
      : apiError.code ?? "REQUEST_FAILED";

  if (statusCode >= 500) {
    console.error(
      JSON.stringify({
        level: "error",
        requestId: (req as Request & { requestId?: string }).requestId,
        code,
        message: apiError.message,
      }),
    );
  }

  res.status(statusCode).json({
    success: false,
    code,
    message:
      statusCode >= 500
        ? "An unexpected server error occurred"
        : apiError.message,
  });
};
