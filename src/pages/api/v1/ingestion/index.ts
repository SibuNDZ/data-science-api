import type { APIRoute } from 'astro';
import { DataIngestionSchema } from '../../../../lib/schemas';
import { z, ZodError } from 'zod';

// Infer the TypeScript type from the Zod schema to ensure they are always in sync.
type DataIngestionRequest = z.infer<typeof DataIngestionSchema>;

// Define our standard API response structure.
interface ServiceResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  timestamp: Date;
  requestId: string;
}

/**
 * A helper function to create consistent JSON responses.
 */
function jsonResponse(body: ServiceResponse, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export const POST: APIRoute = async ({ request }) => {
  const requestId = crypto.randomUUID();

  // 1. Validate Content-Type Header
  const contentType = request.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    return jsonResponse({
      success: false,
      error: {
        code: 'INVALID_HEADER',
        message: 'Content-Type header must be application/json',
      },
      timestamp: new Date(),
      requestId,
    }, 415); // 415 Unsupported Media Type
  }

  // 2. Parse JSON Body
  let body: unknown;
  try {
    body = await request.json();
  } catch (e) {
    return jsonResponse({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Request body contains invalid JSON',
      },
      timestamp: new Date(),
      requestId,
    }, 400); // 400 Bad Request
  }

  // 3. Validate Data and Process
  try {
    const validatedData = DataIngestionSchema.parse(body);
    const processedData = await processIngestion(validatedData);

    return jsonResponse({
      success: true,
      data: processedData,
      timestamp: new Date(),
      requestId,
    }, 200); // 200 OK
  } catch (error) {
    // Handle Zod validation errors
    if (error instanceof ZodError) {
      return jsonResponse({
        success: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'One or more fields failed validation.',
          details: error.errors.map(e => ({
            path: e.path.join('.'),
            message: e.message,
          })),
        },
        timestamp: new Date(),
        requestId,
      }, 400); // 400 Bad Request
    }

    // Handle unexpected server errors
    console.error(`[${requestId}] Unexpected error in data ingestion:`, error);

    return jsonResponse({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.',
      },
      timestamp: new Date(),
      requestId,
    }, 500); // 500 Internal Server Error
  }
};

/**
 * A mock processing function.
 * @param data The validated data ingestion request.
 */
async function processIngestion(data: DataIngestionRequest): Promise<{ id: string; source: string; received: number }> {
  // In a real application, you would interact with a database,
  // message queue, or another service here.
  console.log('Processing data from source:', data.source);
  return {
    id: crypto.randomUUID(),
    source: data.source,
    received: Object.keys(data.data).length,
  };
}