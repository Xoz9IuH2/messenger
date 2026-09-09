import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { WsEvents, type SendMessagePayload, type Message } from '@messenger/shared';
import { randomUUID } from 'node:crypto';

/**
 * WebSocket-шлюз чата.
 * Пока без БД: сообщения просто рассылаются всем в комнате.
 * Позже сюда добавим сохранение в PostgreSQL и авторизацию.
 */
@WebSocketGateway({ cors: { origin: '*' } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  handleConnection(client: Socket) {
    console.log(`Клиент подключился: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    console.log(`Клиент отключился: ${client.id}`);
  }

  @SubscribeMessage(WsEvents.RoomJoin)
  handleJoinRoom(@MessageBody() roomId: string, @ConnectedSocket() client: Socket) {
    client.join(roomId);
    console.log(`${client.id} вошёл в комнату ${roomId}`);
  }

  @SubscribeMessage(WsEvents.RoomLeave)
  handleLeaveRoom(@MessageBody() roomId: string, @ConnectedSocket() client: Socket) {
    client.leave(roomId);
    console.log(`${client.id} покинул комнату ${roomId}`);
  }

  @SubscribeMessage(WsEvents.MessageSend)
  handleMessage(@MessageBody() payload: SendMessagePayload, @ConnectedSocket() client: Socket) {
    const message: Message = {
      id: randomUUID(),
      roomId: payload.roomId,
      authorId: client.id, // временно: позже — id авторизованного пользователя
      text: payload.text,
      createdAt: new Date().toISOString(),
    };
    // Рассылаем всем в комнате, включая отправителя
    this.server.to(payload.roomId).emit(WsEvents.MessageNew, message);
  }
}
