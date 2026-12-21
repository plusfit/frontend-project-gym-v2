import { CampaignListQuery, CreateCampaignRequest } from "../interface/campaign.interface";

export class LoadCampaigns {
  static readonly type = "[Campaigns] Load list";
  constructor(public readonly query: CampaignListQuery = {}) {}
}

export class LoadCampaignDetail {
  static readonly type = "[Campaigns] Load detail";
  constructor(public readonly id: string) {}
}

export class CreateCampaign {
  static readonly type = "[Campaigns] Create";
  constructor(public readonly request: CreateCampaignRequest) {}
}

export class ClearCreateCampaignResult {
  static readonly type = "[Campaigns] Clear create result";
}

export class AddCampaignRecipients {
  static readonly type = "[Campaigns] Add recipients";
  constructor(
    public readonly campaignId: string,
    public readonly clientIds: string[],
  ) {}
}

export class RemoveCampaignRecipient {
  static readonly type = "[Campaigns] Remove recipient";
  constructor(
    public readonly campaignId: string,
    public readonly recipientId: string,
  ) {}
}

export class RestoreCampaignRecipient {
  static readonly type = "[Campaigns] Restore recipient";
  constructor(
    public readonly campaignId: string,
    public readonly recipientId: string,
  ) {}
}

export class MarkCampaignRecipientSent {
  static readonly type = "[Campaigns] Mark recipient sent";
  constructor(
    public readonly campaignId: string,
    public readonly recipientId: string,
  ) {}
}

export class UndoCampaignRecipientSent {
  static readonly type = "[Campaigns] Undo recipient sent";
  constructor(
    public readonly campaignId: string,
    public readonly recipientId: string,
  ) {}
}

export class CloseCampaign {
  static readonly type = "[Campaigns] Close";
  constructor(public readonly campaignId: string) {}
}

export class ReopenCampaign {
  static readonly type = "[Campaigns] Reopen";
  constructor(public readonly campaignId: string) {}
}
