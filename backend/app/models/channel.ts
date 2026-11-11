import { ChannelSchema } from '#database/schema'

// Tabuľka channels. Členstvá (channel_members) majú zložený primárny kľúč,
// ktorý Lucid modely nepodporujú, preto sa pristupuje k nim cez query builder
// v #services/channel_service.
export default class Channel extends ChannelSchema {}
