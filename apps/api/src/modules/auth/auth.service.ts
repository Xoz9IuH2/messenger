import { ConflictException, Injectable } from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { type User as SharedUser } from "@messenger/shared";
import { UsersService } from "../users/users.service.js";
import { JwtService } from "@nestjs/jwt";
import { UnauthorizedException } from "@nestjs/common";

@Injectable()
export class AuthService {
    constructor(private readonly usersService: UsersService, private readonly jwt: JwtService) {}
    async register(username: string, password: string): Promise<SharedUser> {
        const existingUser = await this.usersService.findByUsername(username);
        if (existingUser) {
            throw new ConflictException("User already exists");
        }

        const passwordHash = await bcrypt.hash(password, 10);
        const user = await this.usersService.createUser(username, passwordHash);

        return {
            id: user.id,
            username: user.username,
            createdAt: user.createdAt.toISOString(),
        };
    }
    async login(username: string, password: string) {
        const user = await this.usersService.findByUsername(username);
        if (!user) {
            throw new UnauthorizedException('Invalid credentials');
        }

        const passwordOk = await bcrypt.compare(password, user.passwordHash);
        if (!passwordOk) {
            throw new UnauthorizedException('Invalid credentials');
        }

        const accessToken = await this.jwt.signAsync({
            sub: user.id,
            username: user.username,
        });

        return {
            accessToken,
            user: {
            id: user.id,
            username: user.username,
            createdAt: user.createdAt.toISOString(),
            },
        };
    }    
}
