import { IsEmail, IsNotEmpty, IsString, Length, Matches } from "class-validator";

export class CreateUserDto {
    @IsEmail()
    @IsNotEmpty()
    email!: string;

    @IsString()
    @IsNotEmpty()
    @Length(3, 20)
    username!: string;

    @IsString()
    @IsNotEmpty()
    @Length(8, 64)
    @Matches(/^(?=.*[A-Za-z])(?=.*\d).*$/, {
        message: "password must contain at least one letter and one number",
    })
    password!: string;
}
