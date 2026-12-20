-- Explicitly authorized production curation, 2026-10-24. Not a schema migration.
-- Official Luma metadata was reviewed. Non-tech/mixed/uncertain proposals remain
-- pending. TechBio is not attributed to an invented organization. The historical
-- climate event retains its actual date. Never cancel missing events from partial
-- listings; no cancel_missing_events or external HTTP call is made by this batch.
-- New sources use ES filtering and remain due for their first normal full sync.
-- Claude's verified Madrid event has a documented geography correction and is
-- independently refreshed until its upstream structured geography is available.
-- Safe to execute under psql autocommit or an outer transaction: one DO statement.
DO $curation$
DECLARE
  plan constant jsonb := $plan${
  "organizations": [
    {
      "id": "claude-community-events",
      "name": "Claude Community Events",
      "existing": false,
      "mapping_status": "new_proposed_grouping"
    },
    {
      "id": "github-community-spain-tech-riders",
      "name": "GitHub Community Spain + Tech Riders",
      "existing": true,
      "mapping_status": "exact_existing_reuse"
    },
    {
      "id": "gradient-descending",
      "name": "Gradient Descending",
      "existing": false,
      "mapping_status": "new_proposed_grouping"
    },
    {
      "id": "devexpert",
      "name": "DevExpert",
      "existing": true,
      "mapping_status": "exact_existing_reuse"
    },
    {
      "id": "immersive-creators-meetup",
      "name": "Immersive Creators Meetup",
      "existing": false,
      "mapping_status": "new_proposed_grouping"
    },
    {
      "id": "web3privacy",
      "name": "Web3Privacy Now",
      "existing": false,
      "mapping_status": "new_proposed_grouping"
    },
    {
      "id": "shopify-ecosystem",
      "name": "Shopify Ecosystem",
      "existing": false,
      "mapping_status": "new_proposed_grouping"
    },
    {
      "id": "la-familia",
      "name": "La Familia",
      "existing": false,
      "mapping_status": "new_proposed_grouping"
    },
    {
      "id": "mozilla-barcelona",
      "name": "Mozilla Barcelona",
      "existing": false,
      "mapping_status": "new_proposed_grouping"
    },
    {
      "id": "reactjs-barcelona",
      "name": "ReactJS Barcelona",
      "existing": false,
      "mapping_status": "new_proposed_grouping"
    },
    {
      "id": "tech-barcelona",
      "name": "Tech Barcelona",
      "existing": true,
      "mapping_status": "exact_existing_reuse"
    },
    {
      "id": "bcn-climate-week",
      "name": "BCN Climate Week",
      "existing": false,
      "mapping_status": "new_proposed_grouping"
    }
  ],
  "sources": [
    {
      "suggestion_id": "f27bd189-2bc5-4ffa-9009-fc6a2231a8f3",
      "org_id": "claude-community-events",
      "kind": "luma_calendar",
      "external_id": "cal-TOpA5LAFfuDeFpu",
      "name": "Claude Community Events",
      "url": "https://luma.com/claudecommunity",
      "country_filter": "ES",
      "complete_initial_listing": false
    },
    {
      "suggestion_id": "3fc11baf-c197-431a-ab65-a4d77c0e10c4",
      "org_id": "github-community-spain-tech-riders",
      "kind": "luma_calendar",
      "external_id": "cal-npVDfxKR0AM0dgX",
      "name": "GitHub Community Spain",
      "url": "https://luma.com/ghspain",
      "country_filter": "ES",
      "complete_initial_listing": true
    },
    {
      "suggestion_id": "6625cbb7-a88a-4c7b-ac03-6d91485c120d",
      "org_id": "gradient-descending",
      "kind": "luma_calendar",
      "external_id": "cal-LPMnCK72N8V1Wro",
      "name": "Gradient Descending",
      "url": "https://luma.com/gradientdescending",
      "country_filter": "ES",
      "complete_initial_listing": true
    },
    {
      "suggestion_id": "27a189f3-e093-4526-9308-5077c219addb",
      "org_id": "devexpert",
      "kind": "luma_calendar",
      "external_id": "cal-4OVGkOE9AuAsdlp",
      "name": "Humans in the Loop",
      "url": "https://luma.com/hitl-madrid",
      "country_filter": "ES",
      "complete_initial_listing": true
    },
    {
      "suggestion_id": "c357c2fe-e522-46ac-ad6f-4acd65be5bf0",
      "org_id": "immersive-creators-meetup",
      "kind": "luma_calendar",
      "external_id": "cal-qyEYXHB7STprvwv",
      "name": "Immersive Creators Meetup",
      "url": "https://luma.com/immersivecreatorsmeetup",
      "country_filter": "ES",
      "complete_initial_listing": true
    },
    {
      "suggestion_id": "796bac44-ad49-432d-875a-108b5233fd94",
      "org_id": "web3privacy",
      "kind": "luma_calendar",
      "external_id": "cal-WJeK56sraztsiIa",
      "name": "Web3Privacy Now Events",
      "url": "https://luma.com/web3privacy",
      "country_filter": "ES",
      "complete_initial_listing": true
    }
  ],
  "events": [
    {
      "payload": {
        "external_kind": "luma",
        "external_id": "evt-APv7esTlqIjBsxq",
        "org_id": "github-community-spain-tech-riders",
        "name": "Dev Days | Málaga, Spain",
        "starts_at": "2026-10-27T16:00:00.000Z",
        "ends_at": "2026-10-27T19:00:00.000Z",
        "url": "https://luma.com/t5i2ji0a",
        "city": "Málaga",
        "country": "ES",
        "guest_count": null,
        "canceled": false,
        "id_base": "dev-days-malaga-spain-26",
        "short": "Dev Days | Málaga, Spain"
      },
      "source_external_id": "cal-npVDfxKR0AM0dgX",
      "existing_id": null,
      "normalization_reason": null
    },
    {
      "payload": {
        "external_kind": "luma",
        "external_id": "evt-sKp2KQG5u19TNjF",
        "org_id": "github-community-spain-tech-riders",
        "name": "Dev Days | Students Madrid, Spain",
        "starts_at": "2026-11-06T08:30:00.000Z",
        "ends_at": "2026-11-06T13:30:00.000Z",
        "url": "https://luma.com/e7xm7045",
        "city": "Madrid",
        "country": "ES",
        "guest_count": null,
        "canceled": false,
        "id_base": "dev-days-students-madrid-spain-26",
        "short": "Dev Days | Students Madrid,"
      },
      "source_external_id": "cal-npVDfxKR0AM0dgX",
      "existing_id": null,
      "normalization_reason": null
    },
    {
      "payload": {
        "external_kind": "luma",
        "external_id": "evt-02sDRhst4D4Y5qY",
        "org_id": "devexpert",
        "name": "Humans in the Loop · i = 1",
        "starts_at": "2026-11-12T17:00:00.000Z",
        "ends_at": "2026-11-12T20:00:00.000Z",
        "url": "https://luma.com/tx2ao2t6",
        "city": "Madrid",
        "country": "ES",
        "guest_count": null,
        "canceled": false,
        "id_base": "humans-in-the-loop-i-1-26",
        "short": "Humans in the Loop · i = 1"
      },
      "source_external_id": "cal-4OVGkOE9AuAsdlp",
      "existing_id": "humans-in-the-loop-madrid-20261112",
      "normalization_reason": null,
      "expected_before": {
        "id": "humans-in-the-loop-madrid-20261112",
        "org_id": "devexpert",
        "name": "Humans in the Loop · i = 1",
        "short": "Humans in the Loop",
        "city": "Madrid",
        "starts_on": "2026-11-12",
        "ends_on": null,
        "url": "https://luma.com/tx2ao2t6",
        "kind": "Comunidad",
        "color": "#111113",
        "status": "published",
        "external_kind": "luma",
        "external_id": "evt-02sDRhst4D4Y5qY",
        "source_id": null,
        "starts_at": "2026-11-12T17:00:00+00:00",
        "ends_at": "2026-11-12T20:00:00+00:00"
      }
    },
    {
      "payload": {
        "external_kind": "luma",
        "external_id": "evt-GyeDPG1NcVAV5eU",
        "org_id": "web3privacy",
        "name": "W3PN x MozFest meetup",
        "starts_at": "2026-10-27T16:00:00.000Z",
        "ends_at": "2026-10-27T20:00:00.000Z",
        "url": "https://luma.com/mmfpumzi",
        "city": "Barcelona",
        "country": "ES",
        "guest_count": null,
        "canceled": false,
        "id_base": "w3pn-x-mozfest-meetup-26",
        "short": "W3PN x MozFest meetup"
      },
      "source_external_id": "cal-WJeK56sraztsiIa",
      "existing_id": null,
      "normalization_reason": null
    },
    {
      "payload": {
        "external_kind": "luma",
        "external_id": "evt-l93UfYTuo7bMzDP",
        "org_id": "shopify-ecosystem",
        "name": "After Party - Shopify Ecosystem",
        "starts_at": "2026-11-04T21:30:00.000Z",
        "ends_at": "2026-11-05T02:00:00.000Z",
        "url": "https://luma.com/e9vf6l8d",
        "city": "Madrid",
        "country": "ES",
        "guest_count": null,
        "canceled": false,
        "id_base": "after-party-shopify-ecosystem-26",
        "short": "After Party - Shopify"
      },
      "source_external_id": null,
      "existing_id": null,
      "normalization_reason": null
    },
    {
      "payload": {
        "external_kind": "luma",
        "external_id": "evt-RsIa3u7GsUMMOaY",
        "org_id": "la-familia",
        "name": "El Encuentro 🎩",
        "starts_at": "2026-10-26T08:30:00.000Z",
        "ends_at": "2026-10-26T21:00:00.000Z",
        "url": "https://luma.com/66thrqij",
        "city": "Madrid",
        "country": "ES",
        "guest_count": null,
        "canceled": false,
        "id_base": "el-encuentro-26",
        "short": "El Encuentro 🎩"
      },
      "source_external_id": null,
      "existing_id": null,
      "normalization_reason": null
    },
    {
      "payload": {
        "external_kind": "luma",
        "external_id": "evt-gqhYpruiRV4FlIG",
        "org_id": "mozilla-barcelona",
        "name": "Mozilla Barcelona Meetup",
        "starts_at": "2026-10-27T17:00:00.000Z",
        "ends_at": "2026-10-27T20:00:00.000Z",
        "url": "https://luma.com/9s8iz8v4",
        "city": "Barcelona",
        "country": "ES",
        "guest_count": null,
        "canceled": false,
        "id_base": "mozilla-barcelona-meetup-26",
        "short": "Mozilla Barcelona Meetup"
      },
      "source_external_id": null,
      "existing_id": null,
      "normalization_reason": null
    },
    {
      "payload": {
        "external_kind": "luma",
        "external_id": "evt-8Tn2Re8vWqhwGD9",
        "org_id": "reactjs-barcelona",
        "name": "ReactJS Lodgify October",
        "starts_at": "2026-10-27T17:30:00.000Z",
        "ends_at": "2026-10-27T20:00:00.000Z",
        "url": "https://luma.com/67w196ru",
        "city": "Barcelona",
        "country": "ES",
        "guest_count": null,
        "canceled": false,
        "id_base": "reactjs-lodgify-october-26",
        "short": "ReactJS Lodgify October"
      },
      "source_external_id": null,
      "existing_id": null,
      "normalization_reason": null
    },
    {
      "payload": {
        "external_kind": "luma",
        "external_id": "evt-VNxu5abQ716OQQi",
        "org_id": "tech-barcelona",
        "name": "Tech Spirit Barcelona 2026",
        "starts_at": "2026-12-02T08:00:00.000Z",
        "ends_at": "2026-12-03T17:30:00.000Z",
        "url": "https://luma.com/tsb26",
        "city": "Barcelona",
        "country": "ES",
        "guest_count": null,
        "canceled": false,
        "id_base": "tech-spirit-barcelona-26",
        "short": "Tech Spirit Barcelona 2026"
      },
      "source_external_id": null,
      "existing_id": "tech-spirit-barcelona-26",
      "normalization_reason": null,
      "expected_before": {
        "id": "tech-spirit-barcelona-26",
        "org_id": "tech-barcelona",
        "name": "Tech Spirit Barcelona 2026",
        "short": "Tech Spirit BCN",
        "city": "Barcelona",
        "starts_on": "2026-12-02",
        "ends_on": "2026-12-03",
        "url": "https://www.techbarcelona.com/event/tech-spirit-barcelona-2026/",
        "kind": "Conferencia",
        "color": "#ff4d00",
        "status": "published",
        "external_kind": null,
        "external_id": null,
        "source_id": null,
        "starts_at": null,
        "ends_at": null
      }
    },
    {
      "payload": {
        "external_kind": "luma",
        "external_id": "evt-aOCBMsFZo0PG7Qw",
        "org_id": "bcn-climate-week",
        "name": "Technology and the climate crisis – what can we do in Barcelona?",
        "starts_at": "2026-10-19T16:30:00.000Z",
        "ends_at": "2026-10-19T18:00:00.000Z",
        "url": "https://luma.com/81oo1izz",
        "city": "Barcelona",
        "country": "ES",
        "guest_count": null,
        "canceled": false,
        "id_base": "technology-and-the-climate-crisis-what-26",
        "short": "Technology and the climate"
      },
      "source_external_id": null,
      "existing_id": null,
      "normalization_reason": null
    },
    {
      "payload": {
        "external_kind": "luma",
        "external_id": "evt-4ojpBXTUsGLFtRg",
        "org_id": "claude-community-events",
        "name": "Madrid | Claude Meetup: GovTech & Fintech",
        "starts_at": "2026-10-26T17:00:00.000Z",
        "ends_at": "2026-10-26T19:00:00.000Z",
        "url": "https://luma.com/claude-04sq",
        "city": "Madrid",
        "country": "ES",
        "guest_count": null,
        "canceled": false,
        "id_base": "madrid-claude-meetup-govtech-fintech-26",
        "short": "Madrid | Claude Meetup:"
      },
      "source_external_id": null,
      "existing_id": null,
      "normalization_reason": "Official event address: Lucernario, Digitaliza Madrid, Community of Madrid; direct event description explicitly identifies Claude Madrid. Structured geography is missing; retain standalone refresh instead of attaching to country-filtered source."
    }
  ],
  "suggestions": [
    {
      "city": "Barcelona",
      "created_at": "2026-10-19T04:30:16.748218+00:00",
      "external_id": "cal-TOpA5LAFfuDeFpu",
      "found_via": "discover:barcelona",
      "id": "f27bd189-2bc5-4ffa-9009-fc6a2231a8f3",
      "kind": "luma_calendar",
      "name": "Claude Community Events",
      "starts_on": null,
      "status": "pending",
      "url": "https://luma.com/claudecommunity"
    },
    {
      "city": "Madrid",
      "created_at": "2026-10-19T04:30:11.692336+00:00",
      "external_id": "cal-npVDfxKR0AM0dgX",
      "found_via": "discover:madrid",
      "id": "3fc11baf-c197-431a-ab65-a4d77c0e10c4",
      "kind": "luma_calendar",
      "name": "GitHub Community Spain",
      "starts_on": null,
      "status": "pending",
      "url": "https://luma.com/ghspain"
    },
    {
      "city": "Barcelona",
      "created_at": "2026-10-19T04:30:16.748218+00:00",
      "external_id": "cal-LPMnCK72N8V1Wro",
      "found_via": "discover:barcelona",
      "id": "6625cbb7-a88a-4c7b-ac03-6d91485c120d",
      "kind": "luma_calendar",
      "name": "Gradient Descending",
      "starts_on": null,
      "status": "pending",
      "url": "https://luma.com/gradientdescending"
    },
    {
      "city": "Madrid",
      "created_at": "2026-10-19T04:30:11.692336+00:00",
      "external_id": "cal-4OVGkOE9AuAsdlp",
      "found_via": "discover:madrid",
      "id": "27a189f3-e093-4526-9308-5077c219addb",
      "kind": "luma_calendar",
      "name": "Humans in the Loop",
      "starts_on": null,
      "status": "pending",
      "url": "https://luma.com/hitl-madrid"
    },
    {
      "city": "Barcelona",
      "created_at": "2026-10-19T04:30:16.748218+00:00",
      "external_id": "cal-qyEYXHB7STprvwv",
      "found_via": "discover:barcelona",
      "id": "c357c2fe-e522-46ac-ad6f-4acd65be5bf0",
      "kind": "luma_calendar",
      "name": "Immersive Creators Meetup",
      "starts_on": null,
      "status": "pending",
      "url": "https://luma.com/immersivecreatorsmeetup"
    },
    {
      "city": "Barcelona",
      "created_at": "2026-10-19T04:30:16.748218+00:00",
      "external_id": "cal-WJeK56sraztsiIa",
      "found_via": "discover:barcelona",
      "id": "796bac44-ad49-432d-875a-108b5233fd94",
      "kind": "luma_calendar",
      "name": "Web3Privacy Now Events",
      "starts_on": null,
      "status": "pending",
      "url": "https://luma.com/web3privacy"
    },
    {
      "city": "Madrid",
      "created_at": "2026-10-19T04:30:11.692336+00:00",
      "external_id": "evt-l93UfYTuo7bMzDP",
      "found_via": "discover:madrid",
      "id": "6c526cf9-304a-4dc4-9ea9-b82d322d9d1e",
      "kind": "luma_event",
      "name": "After Party - Shopify Ecosystem",
      "starts_on": "2026-11-04",
      "status": "pending",
      "url": "https://luma.com/e9vf6l8d"
    },
    {
      "city": "Madrid",
      "created_at": "2026-10-19T04:30:11.692336+00:00",
      "external_id": "evt-RsIa3u7GsUMMOaY",
      "found_via": "discover:madrid",
      "id": "a4f452eb-0aab-44a3-bffa-adc211496a9e",
      "kind": "luma_event",
      "name": "El Encuentro 🎩",
      "starts_on": "2026-10-26",
      "status": "pending",
      "url": "https://luma.com/66thrqij"
    },
    {
      "city": "Barcelona",
      "created_at": "2026-10-19T04:30:16.748218+00:00",
      "external_id": "evt-gqhYpruiRV4FlIG",
      "found_via": "discover:barcelona",
      "id": "5cb456d2-a608-4d00-b0cb-99224972acba",
      "kind": "luma_event",
      "name": "Mozilla Barcelona Meetup",
      "starts_on": "2026-10-27",
      "status": "pending",
      "url": "https://luma.com/9s8iz8v4"
    },
    {
      "city": "Barcelona",
      "created_at": "2026-10-19T04:30:16.748218+00:00",
      "external_id": "evt-8Tn2Re8vWqhwGD9",
      "found_via": "discover:barcelona",
      "id": "c641a5e5-1662-4f2f-b301-0d405b46fc54",
      "kind": "luma_event",
      "name": "ReactJS Lodgify October",
      "starts_on": "2026-10-27",
      "status": "pending",
      "url": "https://luma.com/67w196ru"
    },
    {
      "city": "Barcelona",
      "created_at": "2026-10-19T04:30:16.748218+00:00",
      "external_id": "evt-VNxu5abQ716OQQi",
      "found_via": "discover:barcelona",
      "id": "64396210-42eb-4551-b9c2-93f901a65bbe",
      "kind": "luma_event",
      "name": "Tech Spirit Barcelona 2026",
      "starts_on": "2026-12-02",
      "status": "pending",
      "url": "https://luma.com/tsb26"
    },
    {
      "city": "Barcelona",
      "created_at": "2026-10-19T04:30:16.748218+00:00",
      "external_id": "evt-aOCBMsFZo0PG7Qw",
      "found_via": "discover:barcelona",
      "id": "1efdeb6d-d0be-4e1d-85f9-2a1344ddc847",
      "kind": "luma_event",
      "name": "Technology and the climate crisis – what can we do in Barcelona?",
      "starts_on": "2026-10-19",
      "status": "pending",
      "url": "https://luma.com/81oo1izz"
    }
  ],
  "expected_new_events": 9,
  "expected_existing_events": 2,
  "exclusions": [
    {
      "id": "d96b59f8-465e-4d68-8159-8cec1e80a7e0",
      "name": "Aperitivo House Club | Tour",
      "reason": "Aperitivo/drinks social club, not technology agenda"
    },
    {
      "id": "9732c473-b7be-4741-a8ea-3d9a80740908",
      "name": "Arcasiles Group",
      "reason": "Mixed technology/culture/community producer; current cybersecurity event is tech but calendar-wide tech restriction not established"
    },
    {
      "id": "f54e1431-eaab-4b9d-a8ea-123119c8d724",
      "name": "COAST & CLIMB BCN",
      "reason": "Women hiking/nature/movement social calendar"
    },
    {
      "id": "09df772e-2522-4a87-963f-1720f0bf3825",
      "name": "Deep Chats",
      "reason": "Authenticity/storytelling/intention-based personal conversation series"
    },
    {
      "id": "f9758c13-1473-4e22-ba01-c7704d997277",
      "name": "Flabelus Retail Events",
      "reason": "Fashion boutique trunk shows"
    },
    {
      "id": "e288b03a-8c15-42b4-a96c-3b0884d4f762",
      "name": "Guiris de Mierda",
      "reason": "Expat bingo, parties, speed dating, social calendar"
    },
    {
      "id": "9a269eb2-50db-49cf-86d2-7ff776caac1f",
      "name": "holded",
      "reason": "Only upcoming event is magazine launch with entertainment/cocktail; entrepreneurship alone does not establish technology agenda"
    },
    {
      "id": "740a0e09-0e11-4031-a609-476d054e7b86",
      "name": "Hoops Madrid",
      "reason": "Pickup basketball league"
    },
    {
      "id": "389591c6-dc5c-48e5-9f90-79e7e9245289",
      "name": "Ladies Wine Design BCN",
      "reason": "Creative/design wine networking; no software/tech focus established"
    },
    {
      "id": "3f447dc2-8876-438b-a810-584b143a6909",
      "name": "Social Padel Club",
      "reason": "Padel sports/social"
    },
    {
      "id": "64364b0a-0b4a-4e2c-9fe8-08e15ca2849b",
      "name": "Storytelling Barcelona",
      "reason": "Personal human-experience storytelling"
    },
    {
      "id": "24965d67-d7c0-4a79-b495-44fc6b1cb9c7",
      "name": "The Marketing Crew",
      "reason": "General marketing/career/hiring community; no primary technology focus established"
    },
    {
      "id": "a9191dc7-ccb9-4e2e-b7e1-ae012a1a6c0f",
      "name": "ÚNICO Galería",
      "reason": "Architecture/arts/materials gallery talks"
    },
    {
      "id": "09a01ea3-82e5-4135-9669-f430f3f8380d",
      "name": "We Met HERE",
      "reason": "Singles dating/real-life chemistry"
    },
    {
      "id": "36c2daa5-6b02-4ae4-8018-3ac0aaf5579c",
      "name": "🎙️ Ese LIBRO Del Que USTED Me HABLA [ Podcast En Directo] - Entrevista a Alberto Barreiro",
      "reason": "Book/culture/creativity podcast recording"
    },
    {
      "id": "24196b53-e189-42ec-a1d0-3d0ce96249de",
      "name": "BDW: Café y latte art - Café, creatividad y diseño",
      "reason": "Coffee and latte art workshop"
    },
    {
      "id": "3963ad93-6466-4ed8-9e32-e6a73de8a76e",
      "name": "BDW: Showcooking brunch: Sabores de diseño",
      "reason": "Cooking/brunch and kitchen product demonstration"
    },
    {
      "id": "26d99e93-652e-44e2-aa25-f8cf7426daaa",
      "name": "Designing the Food Transition",
      "reason": "Food behaviour/menu design/climate session, not primary technology"
    },
    {
      "id": "290175d8-04a5-4fa3-b1a0-6ba49b520671",
      "name": "Fashion Dreaming | Barcelona Design Week OFF",
      "reason": "Speculative fashion design workshop"
    },
    {
      "id": "36805e1f-d240-4dc0-88f6-01d3b9d20632",
      "name": "INUTILÍSIMAS: Con Devil Press, Quin Effe Y Glaciar",
      "reason": "Comedy/DIY entertainment show"
    },
    {
      "id": "6613b9e3-8a76-4f88-9abd-8258c16610ef",
      "name": "People Planet Pint™: Sustainability Meetup",
      "reason": "General sustainability drinks meetup explicitly no pitches/presentations/panels"
    },
    {
      "id": "ccf706db-2e19-45a3-8489-f94c79504a92",
      "name": "RCB x KEPAPI - 5K RUN + FREE BOWLS",
      "reason": "5K run and food tasting"
    },
    {
      "id": "8764ff68-b60c-4da2-8cf5-c16b2aef1490",
      "name": "Run & Mobility con LULULEMON",
      "reason": "Social run and mobility/stretching"
    },
    {
      "id": "711caec3-6297-47be-877f-617c35f42a21",
      "name": "So… what is TechBio? An AI x Bio evening in Barcelona",
      "reason": "AI/computational biology/drug discovery; proposed descriptive grouping, exact organizing entity not publicly identified"
    },
    {
      "id": "623c88b4-5a95-4889-8c3c-d3889467d08a",
      "name": "Tall People Tardeo 40+ │ Ed. 2 🦒",
      "reason": "Tall-person age-group social party"
    }
  ]
}$plan$::jsonb;
  item jsonb;
  payload jsonb;
  result jsonb;
  current_row jsonb;
  source_key uuid;
  org_matches integer;
  pending_count integer;
  accepted_count integer;
  new_count integer := 0;
  touched_ids text[] := ARRAY[]::text[];
  old_event_ids text[];
  old_org_ids text[];
  old_source_ids uuid[];
  untouched_events jsonb;
  old_orgs jsonb;
  old_sources jsonb;
  untouched_suggestions jsonb;
BEGIN
  perform set_config('TimeZone','UTC',true);
  perform set_config('lock_timeout','5s',true);
  perform set_config('statement_timeout','30s',true);
  perform pg_advisory_xact_lock(hashtext('techxdir:tech-suggestions:20261024'));
  LOCK TABLE public.orgs, public.event_sources, public.events, public.import_suggestions
    IN SHARE ROW EXCLUSIVE MODE;

  select count(*) filter (where s.status='pending'), count(*) filter (where s.status='accepted')
    into pending_count, accepted_count
  from public.import_suggestions s join jsonb_array_elements(plan->'suggestions') p
    on s.id=(p->>'id')::uuid and s.kind=p->>'kind'
    and s.external_id=p->>'external_id' and s.url=p->>'url' and s.name=p->>'name';
  if accepted_count=jsonb_array_length(plan->'suggestions') then
    RAISE NOTICE 'All selected suggestions already accepted; preserving current data.';
    RETURN;
  end if;
  if pending_count<>jsonb_array_length(plan->'suggestions') then
    RAISE EXCEPTION 'Suggestion inventory changed; no writes performed';
  end if;

  -- Guard the only two pre-existing event records this operation may link.
  FOR item IN select * from jsonb_array_elements(plan->'events') LOOP
    if item->>'existing_id' is not null then
      touched_ids:=array_append(touched_ids,item->>'existing_id');
      select jsonb_object_agg(k,to_jsonb(e)->k) into current_row
      from public.events e cross join jsonb_object_keys(item->'expected_before') k
      where e.id=item->>'existing_id';
      if current_row is distinct from item->'expected_before' then
        RAISE EXCEPTION 'Existing event changed: %',item->>'existing_id';
      end if;
    end if;
  END LOOP;
  select array_agg(id),coalesce(jsonb_agg(to_jsonb(e) order by id),'[]') into old_event_ids,untouched_events
    from public.events e where not(id=any(touched_ids));
  select array_agg(id),coalesce(jsonb_agg(to_jsonb(o) order by id),'[]') into old_org_ids,old_orgs from public.orgs o;
  select array_agg(id),coalesce(jsonb_agg(to_jsonb(s) order by id),'[]') into old_source_ids,old_sources from public.event_sources s;
  select coalesce(jsonb_agg(to_jsonb(s) order by id),'[]') into untouched_suggestions
    from public.import_suggestions s where not exists
      (select 1 from jsonb_array_elements(plan->'suggestions') p where s.id=(p->>'id')::uuid);

  FOR item IN select * from jsonb_array_elements(plan->'organizations') LOOP
    select count(*) into org_matches from public.orgs
      where lower(btrim(name))=lower(btrim(item->>'name'));
    if org_matches>1 then RAISE EXCEPTION 'Ambiguous organization: %',item->>'name'; end if;
    if exists(select 1 from public.orgs where id=item->>'id' and name=item->>'name') then
      continue;
    end if;
    if org_matches<>0 or (item->>'existing')::boolean or exists(select 1 from public.orgs where id=item->>'id') then
      RAISE EXCEPTION 'Organization mapping changed: %',item->>'id';
    end if;
    insert into public.orgs(id,name) values(item->>'id',item->>'name');
  END LOOP;

  FOR item IN select * from jsonb_array_elements(plan->'sources') LOOP
    if exists(select 1 from public.event_sources where url=item->>'url'
       or (kind=item->>'kind' and external_id=item->>'external_id')) then
      RAISE EXCEPTION 'Source already exists; reconcile before accepting: %',item->>'url';
    end if;
    insert into public.event_sources(org_id,kind,url,external_id,name,country_filter,enabled)
    values(item->>'org_id',item->>'kind',item->>'url',item->>'external_id',item->>'name','ES',true);
  END LOOP;

  FOR item IN select * from jsonb_array_elements(plan->'events') LOOP
    payload:=item->'payload';
    if payload->>'country'<>'ES' or coalesce(payload->>'city','')='' then
      RAISE EXCEPTION 'Unverified event geography';
    end if;
    source_key:=null;
    if item->>'source_external_id' is not null then
      select id into strict source_key from public.event_sources
        where kind='luma_calendar' and external_id=item->>'source_external_id'
          and org_id=payload->>'org_id';
    end if;
    payload:=payload||jsonb_build_object('source_id',source_key);
    result:=public.ingest_event(payload);
    if result->>'action'='skipped' or result->>'duplicate_of' is not null then
      RAISE EXCEPTION 'Unexpected duplicate/ownership conflict: %',result;
    end if;
    if item->>'existing_id' is not null then
      if result->>'id'<>item->>'existing_id' then RAISE EXCEPTION 'Existing identity was not preserved'; end if;
      -- Preserve the original authored short label while adding provider identity.
      update public.events set short=item->'expected_before'->>'short' where id=result->>'id';
    elsif result->>'action'<>'created' then
      RAISE EXCEPTION 'Unexpected adoption of an unrelated existing event: %',result;
    else
      new_count:=new_count+1;
    end if;
    update public.events set status='published'
      where id=result->>'id' and org_id=payload->>'org_id'
        and external_kind='luma' and external_id=payload->>'external_id'
        and duplicate_of is null and status in('draft','published');
    if not found then RAISE EXCEPTION 'Approved event could not be published: %',result; end if;
  END LOOP;
  if new_count<>(plan->>'expected_new_events')::integer then RAISE EXCEPTION 'Unexpected new-event count'; end if;

  update public.import_suggestions s set status='accepted'
    where exists(select 1 from jsonb_array_elements(plan->'suggestions') p where s.id=(p->>'id')::uuid);

  if (select coalesce(jsonb_agg(to_jsonb(e) order by id),'[]') from public.events e where id=any(old_event_ids))
       is distinct from untouched_events
    or (select coalesce(jsonb_agg(to_jsonb(o) order by id),'[]') from public.orgs o where id=any(old_org_ids))
       is distinct from old_orgs
    or (select coalesce(jsonb_agg(to_jsonb(s) order by id),'[]') from public.event_sources s where id=any(old_source_ids))
       is distinct from old_sources
    or (select coalesce(jsonb_agg(to_jsonb(s) order by id),'[]') from public.import_suggestions s where not exists
       (select 1 from jsonb_array_elements(plan->'suggestions') p where s.id=(p->>'id')::uuid))
       is distinct from untouched_suggestions then
    RAISE EXCEPTION 'Unrelated catalog data changed; rolling back the entire batch';
  end if;
  RAISE NOTICE 'Accepted % proposals, added % sources, created % events and preserved % existing event identities',
    jsonb_array_length(plan->'suggestions'),jsonb_array_length(plan->'sources'),new_count,plan->>'expected_existing_events';
END
$curation$;
