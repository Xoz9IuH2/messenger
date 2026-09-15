import {Injectable} from "@nestjs/common";
import {InjectRepository} from "@nestjs/typeorm";
import {Repository} from "typeorm";
import {User} from "./user.entity.js";

@Injectable()
export class UsersService {

    constructor(
        @InjectRepository(User)
        private readonly userRepository: Repository<User>
    ) {}
    async createUser(username: string, passwordHash: string): Promise<User> {
        const user = this.userRepository.create({ username, passwordHash });
        return this.userRepository.save(user);
    }
    async findByUsername(username: string): Promise<User | null> {
        return this.userRepository.findOneBy({ username });
    }
}