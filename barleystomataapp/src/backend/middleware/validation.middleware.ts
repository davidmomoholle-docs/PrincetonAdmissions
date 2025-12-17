import { NextApiRequest, NextApiResponse } from 'next';
import { ZodSchema, ZodError } from 'zod';

export function validateRequest(schema: ZodSchema) {
    return async (req: NextApiRequest, res: NextApiResponse, next: () => void) => {
        try {
            const validatedData = await schema.parseAsync(req.body);
            req.body = validatedData;
            next();
        } catch (error) {
            if (error instanceof ZodError) {
                res.status(400).json({
                    error: 'Validation failed',
                    details: error.errors
                });
            } else {
                res.status(500).json({
                    error: 'Internal server error',
                    message: 'An unexpected error occurred during validation'
                });
            }
        }
    };
} 