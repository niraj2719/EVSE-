
import { OcppMessage, OcppMessageType } from '../types';

type InboundHandler = (action: string, payload: any) => Promise<any>;

class OcppEngine {
  private messageHistory: OcppMessage[] = [];
  private onMessageUpdate: (messages: OcppMessage[]) => void = () => {};
  private inboundHandler: InboundHandler | null = null;

  setUpdateCallback(callback: (messages: OcppMessage[]) => void) {
    this.onMessageUpdate = callback;
  }

  setInboundHandler(handler: InboundHandler) {
    this.inboundHandler = handler;
  }

  /**
   * Directly inject a message into the history (used for PLC/SLAC logs)
   */
  public logExternal(msg: OcppMessage) {
    this.addMessage(msg);
  }

  private addMessage(msg: OcppMessage) {
    this.messageHistory = [msg, ...this.messageHistory].slice(0, 100);
    this.onMessageUpdate(this.messageHistory);
  }

  generateId() {
    return Math.random().toString(36).substring(2, 11);
  }

  /**
   * CP sends a CALL to CSMS
   */
  async sendCall(action: string, payload: any): Promise<any> {
    const id = this.generateId();
    const message: OcppMessage = {
      id,
      timestamp: Date.now(),
      direction: 'OUT',
      type: 'CALL',
      action,
      payload
    };

    this.addMessage(message);

    return new Promise((resolve) => {
      setTimeout(() => {
        const responsePayload = this.mockCsmsResponse(action, payload);
        const responseMsg: OcppMessage = {
          id,
          timestamp: Date.now(),
          direction: 'IN',
          type: 'CALLRESULT',
          payload: responsePayload
        };
        this.addMessage(responseMsg);
        resolve(responsePayload);
      }, 500);
    });
  }

  /**
   * CSMS sends a CALL to CP (Triggered by user in UI)
   */
  async receiveCallFromCsms(action: string, payload: any): Promise<any> {
    const id = this.generateId();
    const message: OcppMessage = {
      id,
      timestamp: Date.now(),
      direction: 'IN',
      type: 'CALL',
      action,
      payload
    };

    this.addMessage(message);

    if (this.inboundHandler) {
      const response = await this.inboundHandler(action, payload);
      const responseMsg: OcppMessage = {
        id,
        timestamp: Date.now(),
        direction: 'OUT',
        type: 'CALLRESULT',
        payload: response
      };
      this.addMessage(responseMsg);
      return response;
    }
    return { status: 'Rejected' };
  }

  private mockCsmsResponse(action: string, requestPayload: any): any {
    switch (action) {
      case 'BootNotification':
        return { status: 'Accepted', currentTime: new Date().toISOString(), interval: 30 };
      case 'Authorize':
        return { idTagInfo: { status: 'Accepted', expiryDate: new Date(Date.now() + 86400).toISOString() } };
      case 'StartTransaction':
        return { transactionId: Math.floor(Math.random() * 1000000), idTagInfo: { status: 'Accepted' } };
      case 'StopTransaction':
        return { idTagInfo: { status: 'Accepted' } };
      case 'Heartbeat':
        return { currentTime: new Date().toISOString() };
      case 'StatusNotification':
      case 'MeterValues':
        return {};
      default:
        return { status: 'Accepted' };
    }
  }
}

export const ocppEngine = new OcppEngine();
