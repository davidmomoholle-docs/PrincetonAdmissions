import { z } from 'zod';

const configSchema = z.object({
    environment: z.enum(['development', 'production', 'test']),
    api: z.object({
        baseUrl: z.string().url(),
        timeout: z.number().min(1000).max(30000),
        retries: z.number().min(0).max(5)
    }),
    storage: z.object({
        type: z.enum(['local', 's3']),
        bucket: z.string().optional(),
        region: z.string().optional(),
        accessKeyId: z.string().optional(),
        secretAccessKey: z.string().optional()
    }),
    logging: z.object({
        level: z.enum(['debug', 'info', 'warn', 'error']),
        format: z.enum(['json', 'text']),
        destination: z.enum(['console', 'file', 'both'])
    })
});

type Config = z.infer<typeof configSchema>;

export class ConfigService {
    private static instance: ConfigService;
    private config: Config;

    private constructor() {
        this.config = this.loadConfig();
    }

    public static getInstance(): ConfigService {
        if (!ConfigService.instance) {
            ConfigService.instance = new ConfigService();
        }
        return ConfigService.instance;
    }

    private loadConfig(): Config {
        const env = process.env.NODE_ENV || 'development';
        
        const config = {
            environment: env,
            api: {
                baseUrl: process.env.API_BASE_URL || 'http://localhost:3000',
                timeout: parseInt(process.env.API_TIMEOUT || '5000'),
                retries: parseInt(process.env.API_RETRIES || '3')
            },
            storage: {
                type: process.env.STORAGE_TYPE || 'local',
                bucket: process.env.STORAGE_BUCKET,
                region: process.env.STORAGE_REGION,
                accessKeyId: process.env.STORAGE_ACCESS_KEY_ID,
                secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY
            },
            logging: {
                level: process.env.LOG_LEVEL || 'info',
                format: process.env.LOG_FORMAT || 'json',
                destination: process.env.LOG_DESTINATION || 'console'
            }
        };

        return configSchema.parse(config);
    }

    public getConfig(): Config {
        return this.config;
    }

    public getApiConfig() {
        return this.config.api;
    }

    public getStorageConfig() {
        return this.config.storage;
    }

    public getLoggingConfig() {
        return this.config.logging;
    }
} 