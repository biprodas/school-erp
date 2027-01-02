export class QueueBoardTicketDto {
  /** Path on the API's own address (not behind web-2's `/api` proxy). */
  url: string;
  /** Seconds until the link stops working; it opens once. */
  expiresIn: number;
}
