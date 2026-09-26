import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { WsEvents, type SendMessagePayload, type Message } from '@messenger/shared';
import { randomUUID } from 'node:crypto';

interface AuthedUser {
  id: string;
  username: string;
}

@WebSocketGateway({ cors: { origin: '*' } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  constructor(private readonly jwt: JwtService) {}

  @WebSocketServer()
  server!: Server;

  async handleConnection(client: Socket) {
    const token = client.handshake.auth?.token;
    if (typeof token !== 'string' || !token) {
      client.disconnect();
      return;
    }
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; username: string }>(token);
      const user: AuthedUser = { id: payload.sub, username: payload.username };
      client.data.user = user;
      console.log(`Клиент подключился: ${client.id} ${user.username}`);
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    console.log(`Клиент отключился: ${client.id}`);
  }

  @SubscribeMessage(WsEvents.RoomJoin)
  handleJoinRoom(@MessageBody() roomId: string, @ConnectedSocket() client: Socket) {
    if (!client.data.user || typeof roomId !== 'string' || !roomId.trim()) return;
    client.join(roomId.trim());
  }

  @SubscribeMessage(WsEvents.RoomLeave)
  handleLeaveRoom(@MessageBody() roomId: string, @ConnectedSocket() client: Socket) {
    if (!client.data.user || typeof roomId !== 'string') return;
    client.leave(roomId);
  }

  @SubscribeMessage(WsEvents.MessageSend)
  handleMessage(@MessageBody() payload: SendMessagePayload, @ConnectedSocket() client: Socket) {
    const user = client.data.user as AuthedUser | undefined;
    if (!user || !payload?.roomId || typeof payload.text !== 'string') return;
    const text = payload.text.trim();
    if (!text) return;
    const message: Message = {
      id: randomUUID(),
      roomId: payload.roomId,
      authorId: user.id,
      authorUsername: user.username,
      text,
      createdAt: new Date().toISOString(),
    };
    this.server.to(payload.roomId).emit(WsEvents.MessageNew, message);
  }
}
