import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContactsController } from './contacts.controller.js';
import { User } from './user.entity.js';
import { UserContact } from './user-contact.entity.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([User, UserContact])],
  controllers: [UsersController, ContactsController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
