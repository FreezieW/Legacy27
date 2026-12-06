// Versioned server-owned Season 1 configuration. Never delete archived definitions.
export const SEASON={
  "id": 1,
  "name": "Forgotten Ballers",
  "start": "2026-12-07T09:35:00+01:00",
  "end": "2027-01-05T09:35:00+01:00",
  "timezone": "Europe/Berlin",
  "maxXp": 30000,
  "step": 1000,
  "matchCap": 500,
  "levels": [
    {
      "level": 1,
      "xp": 1000,
      "reward": {
        "coins": 500
      }
    },
    {
      "level": 2,
      "xp": 2000,
      "reward": {
        "pack": {
          "count": 2,
          "min": 75,
          "rare": 0,
          "standard": null
        }
      }
    },
    {
      "level": 3,
      "xp": 3000,
      "reward": {
        "coins": 500
      }
    },
    {
      "level": 4,
      "xp": 4000,
      "reward": {
        "pack": {
          "count": 3,
          "min": 75,
          "rare": 0,
          "standard": null
        }
      }
    },
    {
      "level": 5,
      "xp": 5000,
      "reward": {
        "player": "V46FB_SANCHES"
      }
    },
    {
      "level": 6,
      "xp": 6000,
      "reward": {
        "coins": 750
      }
    },
    {
      "level": 7,
      "xp": 7000,
      "reward": {
        "pack": {
          "count": 3,
          "min": 75,
          "rare": 1,
          "standard": "gold"
        }
      }
    },
    {
      "level": 8,
      "xp": 8000,
      "reward": {
        "pack": {
          "count": 2,
          "min": 75,
          "rare": 2,
          "standard": null
        }
      }
    },
    {
      "level": 9,
      "xp": 9000,
      "reward": {
        "coins": 750
      }
    },
    {
      "level": 10,
      "xp": 10000,
      "reward": {
        "player": "V46FB_MARTIAL"
      }
    },
    {
      "level": 11,
      "xp": 11000,
      "reward": {
        "pack": {
          "count": 3,
          "min": 75,
          "rare": 1,
          "standard": "gold"
        }
      }
    },
    {
      "level": 12,
      "xp": 12000,
      "reward": {
        "coins": 1000
      }
    },
    {
      "level": 13,
      "xp": 13000,
      "reward": {
        "pack": {
          "count": 5,
          "min": 75,
          "rare": 2,
          "standard": "premium"
        }
      }
    },
    {
      "level": 14,
      "xp": 14000,
      "reward": {
        "pack": {
          "count": 1,
          "min": 77,
          "rare": 0,
          "standard": null
        }
      }
    },
    {
      "level": 15,
      "xp": 15000,
      "reward": {
        "player": "V46FB_ALLI"
      }
    },
    {
      "level": 16,
      "xp": 16000,
      "reward": {
        "coins": 1000
      }
    },
    {
      "level": 17,
      "xp": 17000,
      "reward": {
        "pack": {
          "count": 5,
          "min": 75,
          "rare": 2,
          "standard": "premium"
        }
      }
    },
    {
      "level": 18,
      "xp": 18000,
      "reward": {
        "pack": {
          "count": 3,
          "min": 75,
          "rare": 3,
          "standard": null
        }
      }
    },
    {
      "level": 19,
      "xp": 19000,
      "reward": {
        "coins": 1250
      }
    },
    {
      "level": 20,
      "xp": 20000,
      "reward": {
        "player": "V46FB_COUTINHO"
      }
    },
    {
      "level": 21,
      "xp": 21000,
      "reward": {
        "coins": 1500
      }
    },
    {
      "level": 22,
      "xp": 22000,
      "reward": {
        "pack": {
          "count": 1,
          "min": 78,
          "rare": 0,
          "standard": null
        }
      }
    },
    {
      "level": 23,
      "xp": 23000,
      "reward": {
        "pack": {
          "count": 5,
          "min": 75,
          "rare": 2,
          "standard": "premium"
        }
      }
    },
    {
      "level": 24,
      "xp": 24000,
      "reward": {
        "coins": 1500
      }
    },
    {
      "level": 25,
      "xp": 25000,
      "reward": {
        "player": "V46FB_JAMES"
      }
    },
    {
      "level": 26,
      "xp": 26000,
      "reward": {
        "coins": 2000
      }
    },
    {
      "level": 27,
      "xp": 27000,
      "reward": {
        "pack": {
          "count": 1,
          "min": 80,
          "rare": 0,
          "standard": null
        }
      }
    },
    {
      "level": 28,
      "xp": 28000,
      "reward": {
        "coins": 2500
      }
    },
    {
      "level": 29,
      "xp": 29000,
      "reward": {
        "pack": {
          "count": 5,
          "min": 75,
          "rare": 5,
          "standard": null
        }
      }
    },
    {
      "level": 30,
      "xp": 30000,
      "reward": {
        "player": "V46FB_POGBA"
      }
    }
  ],
  "daily": {
    "id": "daily",
    "title": "Daily Objectives",
    "release": "2026-12-07T09:35:00+01:00",
    "tasks": [
      {
        "id": "games",
        "title": "Spiele 2 Matches",
        "metric": "games",
        "target": 2,
        "reward": {
          "xp": 100
        },
        "filter": {}
      },
      {
        "id": "goals",
        "title": "Erziele 3 Tore",
        "metric": "goals",
        "target": 3,
        "reward": {
          "xp": 100
        },
        "filter": {}
      },
      {
        "id": "wins",
        "title": "Gewinne 1 Match",
        "metric": "wins",
        "target": 1,
        "reward": {
          "xp": 100
        },
        "filter": {}
      }
    ],
    "reward": {
      "coins": 250
    }
  },
  "weekly": {
    "id": "weekly",
    "title": "Weekly Objectives",
    "release": "2026-12-07T09:35:00+01:00",
    "tasks": [
      {
        "id": "games",
        "title": "Spiele 15 Matches",
        "metric": "games",
        "target": 15,
        "reward": {
          "xp": 500
        },
        "filter": {}
      },
      {
        "id": "wins",
        "title": "Gewinne 8 Matches",
        "metric": "wins",
        "target": 8,
        "reward": {
          "xp": 500
        },
        "filter": {}
      },
      {
        "id": "goals",
        "title": "Erziele 25 Tore",
        "metric": "goals",
        "target": 25,
        "reward": {
          "xp": 500
        },
        "filter": {}
      },
      {
        "id": "assists",
        "title": "Erziele 15 Vorlagen",
        "metric": "assists",
        "target": 15,
        "reward": {
          "xp": 500
        },
        "filter": {}
      },
      {
        "id": "clean",
        "title": "Spiele 3-mal zu null",
        "metric": "clean",
        "target": 3,
        "reward": {
          "xp": 500
        },
        "filter": {}
      }
    ],
    "reward": {
      "xp": 500,
      "pack": {
        "count": 2,
        "min": 75,
        "rare": 0,
        "standard": null
      }
    }
  },
  "milestones": {
    "id": "milestones",
    "title": "Season-Meilensteine",
    "release": "2026-12-07T09:35:00+01:00",
    "tasks": [
      {
        "id": "g25",
        "title": "Spiele 25 Matches",
        "metric": "games",
        "target": 25,
        "reward": {
          "coins": 500
        },
        "filter": {}
      },
      {
        "id": "g50",
        "title": "Spiele 50 Matches",
        "metric": "games",
        "target": 50,
        "reward": {
          "pack": {
            "count": 3,
            "min": 75,
            "rare": 1,
            "standard": "gold"
          }
        },
        "filter": {}
      },
      {
        "id": "g100",
        "title": "Spiele 100 Matches",
        "metric": "games",
        "target": 100,
        "reward": {
          "pack": {
            "count": 5,
            "min": 75,
            "rare": 2,
            "standard": "premium"
          }
        },
        "filter": {}
      },
      {
        "id": "w25",
        "title": "Gewinne 25 Matches",
        "metric": "wins",
        "target": 25,
        "reward": {
          "coins": 750
        },
        "filter": {}
      },
      {
        "id": "w50",
        "title": "Gewinne 50 Matches",
        "metric": "wins",
        "target": 50,
        "reward": {
          "pack": {
            "count": 1,
            "min": 78,
            "rare": 0,
            "standard": null
          }
        },
        "filter": {}
      },
      {
        "id": "go100",
        "title": "Erziele 100 Tore",
        "metric": "goals",
        "target": 100,
        "reward": {
          "pack": {
            "count": 2,
            "min": 75,
            "rare": 2,
            "standard": null
          }
        },
        "filter": {}
      },
      {
        "id": "go200",
        "title": "Erziele 200 Tore",
        "metric": "goals",
        "target": 200,
        "reward": {
          "pack": {
            "count": 1,
            "min": 80,
            "rare": 0,
            "standard": null
          }
        },
        "filter": {}
      },
      {
        "id": "a100",
        "title": "Erziele 100 Vorlagen",
        "metric": "assists",
        "target": 100,
        "reward": {
          "pack": {
            "count": 5,
            "min": 75,
            "rare": 2,
            "standard": "premium"
          }
        },
        "filter": {}
      },
      {
        "id": "c25",
        "title": "Spiele 25-mal zu null",
        "metric": "clean",
        "target": 25,
        "reward": {
          "coins": 1000
        },
        "filter": {}
      }
    ],
    "reward": null
  },
  "objectives": [
    {
      "id": "karius",
      "title": "Loris Karius",
      "release": "2026-12-07T09:35:00+01:00",
      "tasks": [
        {
          "id": "g",
          "title": "Spiele 8 Matches mit einem deutschen Torwart in der Startelf",
          "metric": "games",
          "target": 8,
          "reward": {
            "xp": 200
          },
          "filter": {
            "starter": {
              "nation": "Deutschland",
              "positions": [
                "TW"
              ]
            }
          }
        },
        {
          "id": "c",
          "title": "Spiele 5-mal zu null",
          "metric": "clean",
          "target": 5,
          "reward": {
            "coins": 300
          },
          "filter": {}
        },
        {
          "id": "w",
          "title": "Gewinne 5 Matches mit einem Liverpool-Spieler in der Startelf",
          "metric": "wins",
          "target": 5,
          "reward": {
            "xp": 200
          },
          "filter": {
            "starter": {
              "club": "Liverpool FC"
            }
          }
        },
        {
          "id": "s",
          "title": "Absolviere 25 Torwartparaden",
          "metric": "saves",
          "target": 25,
          "reward": {
            "pack": {
              "count": 2,
              "min": 75,
              "rare": 0,
              "standard": null
            }
          },
          "filter": {}
        }
      ],
      "reward": {
        "player": "V46FB_KARIUS"
      }
    },
    {
      "id": "fati",
      "title": "Ansu Fati",
      "release": "2026-12-07T09:35:00+01:00",
      "tasks": [
        {
          "id": "g",
          "title": "Triff in 5 unterschiedlichen Matches mit einem spanischen Spieler",
          "metric": "scoringMatches",
          "target": 5,
          "reward": {
            "xp": 200
          },
          "filter": {
            "actor": {
              "nation": "Spanien"
            }
          }
        },
        {
          "id": "b",
          "title": "Spiele 10 Matches mit einem Barcelona-Spieler in der Startelf",
          "metric": "games",
          "target": 10,
          "reward": {
            "coins": 300
          },
          "filter": {
            "starter": {
              "club": "FC Barcelona"
            }
          }
        },
        {
          "id": "f",
          "title": "Erziele 5 Tore mit Flügelspielern",
          "metric": "goals",
          "target": 5,
          "reward": {
            "xp": 200
          },
          "filter": {
            "actor": {
              "positions": [
                "LF",
                "RF",
                "LM",
                "RM"
              ]
            }
          }
        },
        {
          "id": "w",
          "title": "Gewinne 5 Matches mit mindestens 2 spanischen Spielern in der Startelf",
          "metric": "wins",
          "target": 5,
          "reward": {
            "pack": {
              "count": 2,
              "min": 75,
              "rare": 0,
              "standard": null
            }
          },
          "filter": {
            "starter": {
              "nation": "Spanien",
              "count": 2
            }
          }
        }
      ],
      "reward": {
        "player": "V46FB_FATI"
      }
    },
    {
      "id": "bellerin",
      "title": "Héctor Bellerín",
      "release": "2026-12-12T19:00:00+01:00",
      "tasks": [
        {
          "id": "g",
          "title": "Spiele 10 Matches mit einem spanischen Verteidiger in der Startelf",
          "metric": "games",
          "target": 10,
          "reward": {
            "xp": 250
          },
          "filter": {
            "starter": {
              "nation": "Spanien",
              "positions": [
                "IV",
                "LV",
                "RV"
              ]
            }
          }
        },
        {
          "id": "a",
          "title": "Erziele 5 Vorlagen mit Außenverteidigern",
          "metric": "assists",
          "target": 5,
          "reward": {
            "coins": 500
          },
          "filter": {
            "actor": {
              "positions": [
                "LV",
                "RV"
              ]
            }
          }
        },
        {
          "id": "w",
          "title": "Gewinne 5 Matches mit einem Arsenal-Spieler in der Startelf",
          "metric": "wins",
          "target": 5,
          "reward": {
            "xp": 250
          },
          "filter": {
            "starter": {
              "club": "Arsenal FC"
            }
          }
        },
        {
          "id": "t",
          "title": "Gewinne 20 Zweikämpfe mit Verteidigern",
          "metric": "tackles",
          "target": 20,
          "reward": {
            "pack": {
              "count": 3,
              "min": 75,
              "rare": 0,
              "standard": null
            }
          },
          "filter": {
            "actor": {
              "positions": [
                "IV",
                "LV",
                "RV"
              ]
            }
          }
        }
      ],
      "reward": {
        "player": "V46FB_BELLERIN"
      }
    },
    {
      "id": "pepe",
      "title": "Nicolas Pépé",
      "release": "2026-12-16T19:00:00+01:00",
      "tasks": [
        {
          "id": "g",
          "title": "Erziele 8 Tore mit Flügelspielern",
          "metric": "goals",
          "target": 8,
          "reward": {
            "xp": 250
          },
          "filter": {
            "actor": {
              "positions": [
                "LF",
                "RF",
                "LM",
                "RM"
              ]
            }
          }
        },
        {
          "id": "a",
          "title": "Erziele 5 Vorlagen mit ivorischen Spielern",
          "metric": "assists",
          "target": 5,
          "reward": {
            "coins": 500
          },
          "filter": {
            "actor": {
              "nation": "Elfenbeinküste"
            }
          }
        },
        {
          "id": "p",
          "title": "Spiele 10 Matches mit einem Arsenal-Spieler in der Startelf",
          "metric": "games",
          "target": 10,
          "reward": {
            "xp": 250
          },
          "filter": {
            "starter": {
              "club": "Arsenal FC"
            }
          }
        },
        {
          "id": "f",
          "title": "Erziele 3 Finessetore mit Flügelspielern",
          "metric": "goals",
          "target": 3,
          "reward": {
            "pack": {
              "count": 3,
              "min": 75,
              "rare": 0,
              "standard": null
            }
          },
          "filter": {
            "actor": {
              "positions": [
                "LF",
                "RF",
                "LM",
                "RM"
              ]
            },
            "variant": "finesse"
          }
        }
      ],
      "reward": {
        "player": "V46FB_PEPE"
      }
    },
    {
      "id": "werner",
      "title": "Timo Werner",
      "release": "2026-12-20T19:00:00+01:00",
      "tasks": [
        {
          "id": "g",
          "title": "Erziele 15 Tore mit deutschen Spielern",
          "metric": "goals",
          "target": 15,
          "reward": {
            "xp": 300
          },
          "filter": {
            "actor": {
              "nation": "Deutschland"
            }
          }
        },
        {
          "id": "s",
          "title": "Triff in 8 unterschiedlichen Matches mit einem Stürmer",
          "metric": "scoringMatches",
          "target": 8,
          "reward": {
            "coins": 750
          },
          "filter": {
            "actor": {
              "positions": [
                "ST"
              ]
            }
          }
        },
        {
          "id": "w",
          "title": "Gewinne 10 Matches mit einem RB-Leipzig-Spieler in der Startelf",
          "metric": "wins",
          "target": 10,
          "reward": {
            "xp": 300
          },
          "filter": {
            "starter": {
              "club": "RB Leipzig"
            }
          }
        },
        {
          "id": "l",
          "title": "Erziele 5 Low-Driven-Tore",
          "metric": "goals",
          "target": 5,
          "reward": {
            "pack": {
              "count": 2,
              "min": 75,
              "rare": 2,
              "standard": null
            }
          },
          "filter": {
            "variant": "low"
          }
        }
      ],
      "reward": {
        "player": "V46FB_WERNER"
      }
    }
  ],
  "sbcs": [
    {
      "id": "kurzawa",
      "title": "Layvin Kurzawa",
      "release": "2026-12-10T19:00:00+01:00",
      "segments": [
        {
          "rating": 80,
          "field": "nation",
          "value": "Frankreich",
          "count": 11
        }
      ],
      "reward": {
        "player": "V46FB_KURZAWA"
      }
    },
    {
      "id": "bailly",
      "title": "Eric Bailly",
      "release": "2026-12-14T19:00:00+01:00",
      "segments": [
        {
          "rating": 81,
          "field": "league",
          "value": "Premier League",
          "count": 11
        }
      ],
      "reward": {
        "player": "V46FB_BAILLY"
      }
    },
    {
      "id": "umtiti",
      "title": "Samuel Umtiti",
      "release": "2026-12-18T19:00:00+01:00",
      "segments": [
        {
          "rating": 82,
          "field": "nation",
          "value": "Frankreich",
          "count": 11
        },
        {
          "rating": 83,
          "field": "league",
          "value": "La Liga",
          "count": 11
        }
      ],
      "reward": {
        "player": "V46FB_UMTITI"
      }
    },
    {
      "id": "isco",
      "title": "Isco",
      "release": "2026-12-22T19:00:00+01:00",
      "segments": [
        {
          "rating": 83,
          "field": "nation",
          "value": "Spanien",
          "count": 11
        },
        {
          "rating": 84,
          "field": "league",
          "value": "La Liga",
          "count": 11
        }
      ],
      "reward": {
        "player": "V46FB_ISCO"
      }
    }
  ],
  "firstWeekReset": "2026-12-14T19:00:00+01:00"
};
export const start=Date.parse(SEASON.start),end=Date.parse(SEASON.end);
export const active=now=>now>=start&&now<end;
export const released=(entry,now)=>now>=Date.parse(entry.release);
export function period(kind,now){const t=Math.min(now,end-1);if(kind==='daily'){const day=86400000,offset=18*3600000;return String(Math.floor((t-offset)/day)*day+offset);}if(kind==='weekly'){const first=Date.parse(SEASON.firstWeekReset);return String(t<first?start:first+Math.floor((t-first)/604800000)*604800000);}return 'season';}
export function nextReset(kind,now){const t=Number(period(kind,now));return Math.min(end,kind==='daily'?t+86400000:kind==='weekly'?(t===start?Date.parse(SEASON.firstWeekReset):t+604800000):end);}
export function publicNews(now){if(now<start)return [];const out=[{id:'S1_START',title:'SEASON 1 IS LIVE',description:'Forgotten Ballers ist jetzt verfügbar. Verdiene XP, schließe Objectives ab und sichere dir exklusive Spielerbelohnungen.',player:'V46FB_POGBA',at:start}];for(const g of SEASON.objectives)if(released(g,now))out.push({id:'S1_OBJ_'+g.id,title:'NEW FORGOTTEN BALLER',description:g.title+' ist jetzt über Objectives erhältlich.',player:g.reward.player,at:Date.parse(g.release)});for(const g of SEASON.sbcs)if(released(g,now))out.push({id:'S1_SBC_'+g.id,title:'NEW SBC AVAILABLE',description:'Schließe die neue '+g.title+'-SBC ab und verstärke deine Mannschaft.',player:g.reward.player});return out.sort((a,b)=>b.at-a.at);}
