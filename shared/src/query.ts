import { z } from 'zod';

// A list endpoint that takes no query parameters (SDS 5.1): checkQuery refuses every parameter.
export const noQuerySchema = z.object({});
