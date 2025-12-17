import { ConfigService } from './config.service';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
    timestamp: string;
    level: LogLevel;
    message: string;
    context?: Record<string, any>;
}

export class LoggingService {
    private static instance: LoggingService;
    private config = ConfigService.getInstance().getLoggingConfig();

    private constructor() {}

    public static getInstance(): LoggingService {
        if (!LoggingService.instance) {
            LoggingService.instance = new LoggingService();
        }
        return LoggingService.instance;
    }

    private formatLogEntry(level: LogLevel, message: string, context?: Record<string, any>): LogEntry {
        return {
            timestamp: new Date().toISOString(),
            level,
            message,
            context
        };
    }

    private shouldLog(level: LogLevel): boolean {
        const levels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
        const configLevel = this.config.level;
        return levels.indexOf(level) >= levels.indexOf(configLevel);
    }

    private log(level: LogLevel, message: string, context?: Record<string, any>) {
        if (!this.shouldLog(level)) {
            return;
        }

        const entry = this.formatLogEntry(level, message, context);
        
        if (this.config.format === 'json') {
            console.log(JSON.stringify(entry));
        } else {
            console.log(`[${entry.timestamp}] ${entry.level.toUpperCase()}: ${entry.message}`);
            if (context) {
                console.log('Context:', context);
            }
        }
    }

    public debug(message: string, context?: Record<string, any>) {
        this.log('debug', message, context);
    }

    public info(message: string, context?: Record<string, any>) {
        this.log('info', message, context);
    }

    public warn(message: string, context?: Record<string, any>) {
        this.log('warn', message, context);
    }

    public error(message: string, context?: Record<string, any>) {
        this.log('error', message, context);
    }
} 