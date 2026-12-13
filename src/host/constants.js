/** Facts about the CN Petit Planet endpoints. Kept in one place so tests can pin them. */

export const PLUGIN_ID = 'petit-planet'
export const ROUTE_PREFIX = '/petit-planet/api'
export const ASSET_PREFIX = '/petit-planet/assets'

export const GAME_BIZ = 'hyg_cn'
export const REGION = 'prod_gf_cn'
export const GAME_ID = 10

export const TAKUMI = 'https://api-takumi.mihoyo.com'
export const TAKUMI_RECORD = 'https://api-takumi-record.mihoyo.com'
export const BBS = 'https://bbs-api.miyoushe.com'
export const PASSPORT = 'https://passport-api.miyoushe.com'

export const WEB_APP_ID = 'bll8iq97cem8'
export const RECORD_DS_SALT = 'xV8v4Qu54lUKrEYFZkJhB8cuOh9Asafs'
export const CARD_DS_SALT = '7a047e46eadd8693f09513e55bdf6bd8'
export const APP_VERSION = '2.118.1'

export const HYG_API = `${TAKUMI}/event/game_record_hyg/api/hyg`
export const ROLE_BASIC_URL = `${HYG_API}/role/basicInfo`
export const ARCHIVE_INDEX_URL = `${HYG_API}/index`
export const NPC_BASIC_URL = `${HYG_API}/npc/basic`
export const GAME_ROLES_URL = `${TAKUMI}/binding/api/getUserGameRolesByCookie`
export const RECORD_CARD_URL = `${TAKUMI_RECORD}/game_record/app/card/wapi/getGameRecordCard`
export const RECORD_CARD_FALLBACK_URL = `${TAKUMI_RECORD}/game_record/card/wapi/getGameRecordCard`
export const USER_FULL_INFO_URL = `${BBS}/user/wapi/getUserFullInfo`
export const QR_CREATE_URL = `${PASSPORT}/account/ma-cn-passport/web/createQRLogin`
export const QR_QUERY_URL = `${PASSPORT}/account/ma-cn-passport/web/queryQRLoginStatus`

export const REQUEST_TIMEOUT_MS = 10_000
export const QR_TTL_SECONDS = 180
