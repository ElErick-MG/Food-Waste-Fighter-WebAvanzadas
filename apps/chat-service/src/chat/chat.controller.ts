import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';

@ApiTags('Chat')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly chatGateway: ChatGateway,
  ) {}

  @Get('rooms/general')
  @ApiOperation({ summary: 'Obtiene la sala General de la empresa y el historial reciente' })
  async general(@Req() req: any) {
    const room = await this.chatService.ensureGeneralRoom(req.user.companyId);
    const history = await this.chatService.history(req.user.companyId, room.id);
    return {
      room,
      ...history,
      onlineUsers: this.chatGateway.getOnlineUsers(req.user.companyId),
    };
  }

  @Get('rooms/:roomId/messages')
  @ApiOperation({ summary: 'Historial paginado por cursor de una sala autorizada (máx. 50 mensajes)' })
  @ApiQuery({ name: 'before', required: false, description: 'ID de mensaje cursor para cargar anteriores' })
  history(
    @Param('roomId') roomId: string,
    @Query('before') before: string | undefined,
    @Req() req: any,
  ) {
    return this.chatService.history(req.user.companyId, roomId, before);
  }

  @Get('overview')
  @ApiOperation({ summary: 'Resumen de chat (usuarios conectados y últimos mensajes) para composición del API Gateway' })
  async overview(@Req() req: any) {
    const room = await this.chatService.ensureGeneralRoom(req.user.companyId);
    const history = await this.chatService.history(req.user.companyId, room.id, undefined, 5);
    const onlineUsers = this.chatGateway.getOnlineUsers(req.user.companyId);
    return {
      roomId: room.id,
      roomName: room.name,
      onlineCount: onlineUsers.length,
      onlineUsers,
      recentMessages: history.messages,
    };
  }
}
