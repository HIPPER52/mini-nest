import { z } from 'zod';

export class CreateUserDto {
    email!: string;
    username!: string;
    password!: string;
}

export const CreateUserSchema = z.object({
    email: z.email(),
    username: z.string().min(3).max(20),
    password: z.string()
        .min(8)
        .max(64)
        .regex(/^(?=.*[A-Za-z])(?=.*\d).*$/, 'password must contain at least one letter and one number'),
}).transform((value) => Object.assign(new CreateUserDto(), value));
