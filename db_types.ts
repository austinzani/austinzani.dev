export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      albums_of_the_year: {
        Row: {
          album: string
          album_art_url: string
          apple_link: string
          artist: string
          blurb: string | null
          created_at: string
          id: number
          panel_color: string | null
          rank: number
          spotify_link: string
          vinyl_link: string | null
          year: number
        }
        Insert: {
          album: string
          album_art_url: string
          apple_link: string
          artist: string
          blurb?: string | null
          created_at?: string
          id?: number
          panel_color?: string | null
          rank: number
          spotify_link: string
          vinyl_link?: string | null
          year: number
        }
        Update: {
          album?: string
          album_art_url?: string
          apple_link?: string
          artist?: string
          blurb?: string | null
          created_at?: string
          id?: number
          panel_color?: string | null
          rank?: number
          spotify_link?: string
          vinyl_link?: string | null
          year?: number
        }
        Relationships: []
      }
      dog_log: {
        Row: {
          created_at: string
          discord_message_id: string | null
          dog_count: number
          duration_seconds: number | null
          id: number
          meal: string | null
          meal_date: string
          original_path: string | null
          poster_path: string | null
          sentence_id: number
          status: string
          struck_at: string | null
          submitted_at: string
          video_path: string | null
        }
        Insert: {
          created_at?: string
          discord_message_id?: string | null
          dog_count: number
          duration_seconds?: number | null
          id?: number
          meal?: string | null
          meal_date?: string
          original_path?: string | null
          poster_path?: string | null
          sentence_id: number
          status?: string
          struck_at?: string | null
          submitted_at?: string
          video_path?: string | null
        }
        Update: {
          created_at?: string
          discord_message_id?: string | null
          dog_count?: number
          duration_seconds?: number | null
          id?: number
          meal?: string | null
          meal_date?: string
          original_path?: string | null
          poster_path?: string | null
          sentence_id?: number
          status?: string
          struck_at?: string | null
          submitted_at?: string
          video_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dog_log_sentence_id_fkey"
            columns: ["sentence_id"]
            isOneToOne: false
            referencedRelation: "hot_dog_sentence"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_pick: {
        Row: {
          overall_pick: number
          pick_in_round: number
          player_id: number | null
          round: number
          team_id: number
          year: number
        }
        Insert: {
          overall_pick: number
          pick_in_round: number
          player_id?: number | null
          round: number
          team_id: number
          year: number
        }
        Update: {
          overall_pick?: number
          pick_in_round?: number
          player_id?: number | null
          round?: number
          team_id?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "draft_pick_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "player"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_pick_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "game_detail"
            referencedColumns: ["away_team_id"]
          },
          {
            foreignKeyName: "draft_pick_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "game_detail"
            referencedColumns: ["home_team_id"]
          },
          {
            foreignKeyName: "draft_pick_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_pick_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_season"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "draft_pick_year_fkey"
            columns: ["year"]
            isOneToOne: false
            referencedRelation: "season"
            referencedColumns: ["year"]
          },
        ]
      }
      final_roster: {
        Row: {
          player_id: number
          slot: string | null
          team_id: number
        }
        Insert: {
          player_id: number
          slot?: string | null
          team_id: number
        }
        Update: {
          player_id?: number
          slot?: string | null
          team_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "final_roster_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "player"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "final_roster_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "game_detail"
            referencedColumns: ["away_team_id"]
          },
          {
            foreignKeyName: "final_roster_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "game_detail"
            referencedColumns: ["home_team_id"]
          },
          {
            foreignKeyName: "final_roster_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "final_roster_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_season"
            referencedColumns: ["team_id"]
          },
        ]
      }
      game: {
        Row: {
          away_score: number | null
          away_seed: number | null
          away_team: number | null
          created_at: string | null
          home_score: number | null
          home_seed: number | null
          home_team: number
          is_bye_week: boolean
          is_playoffs: boolean
          is_toilet_bowl: boolean
          is_winners_bracket: boolean
          week: number
          winning_team: number | null
          year: number
        }
        Insert: {
          away_score?: number | null
          away_seed?: number | null
          away_team?: number | null
          created_at?: string | null
          home_score?: number | null
          home_seed?: number | null
          home_team: number
          is_bye_week: boolean
          is_playoffs: boolean
          is_toilet_bowl: boolean
          is_winners_bracket: boolean
          week: number
          winning_team?: number | null
          year: number
        }
        Update: {
          away_score?: number | null
          away_seed?: number | null
          away_team?: number | null
          created_at?: string | null
          home_score?: number | null
          home_seed?: number | null
          home_team?: number
          is_bye_week?: boolean
          is_playoffs?: boolean
          is_toilet_bowl?: boolean
          is_winners_bracket?: boolean
          week?: number
          winning_team?: number | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "game_away_team_fkey"
            columns: ["away_team"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_home_team_fkey"
            columns: ["home_team"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_winning_team_fkey"
            columns: ["winning_team"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
        ]
      }
      high_point: {
        Row: {
          created_at: string | null
          high_point: number | null
          high_point_manager: number | null
          low_point: number | null
          low_point_manager: number | null
          week: number
          year: number
        }
        Insert: {
          created_at?: string | null
          high_point?: number | null
          high_point_manager?: number | null
          low_point?: number | null
          low_point_manager?: number | null
          week: number
          year: number
        }
        Update: {
          created_at?: string | null
          high_point?: number | null
          high_point_manager?: number | null
          low_point?: number | null
          low_point_manager?: number | null
          week?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "high_point_high_point_manager_fkey"
            columns: ["high_point_manager"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "high_point_low_point_manager_fkey"
            columns: ["low_point_manager"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
        ]
      }
      hot_dog_sentence: {
        Row: {
          chestnut_number: number
          completed_at: string | null
          created_at: string
          id: number
          manager_id: number
          season: number
          started_at: string | null
        }
        Insert: {
          chestnut_number: number
          completed_at?: string | null
          created_at?: string
          id?: number
          manager_id: number
          season: number
          started_at?: string | null
        }
        Update: {
          chestnut_number?: number
          completed_at?: string | null
          created_at?: string
          id?: number
          manager_id?: number
          season?: number
          started_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hot_dog_sentence_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
        ]
      }
      import_run: {
        Row: {
          error: string | null
          finished_at: string | null
          id: number
          raw_path: string | null
          source: string
          started_at: string
          status: string
          week: number | null
          year: number | null
        }
        Insert: {
          error?: string | null
          finished_at?: string | null
          id?: number
          raw_path?: string | null
          source: string
          started_at?: string
          status: string
          week?: number | null
          year?: number | null
        }
        Update: {
          error?: string | null
          finished_at?: string | null
          id?: number
          raw_path?: string | null
          source?: string
          started_at?: string
          status?: string
          week?: number | null
          year?: number | null
        }
        Relationships: []
      }
      league_memberships: {
        Row: {
          created_at: string
          id: number
          league_id: number
          manager_id: number
          role: Database["public"]["Enums"]["league_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: never
          league_id: number
          manager_id: number
          role?: Database["public"]["Enums"]["league_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: never
          league_id?: number
          manager_id?: number
          role?: Database["public"]["Enums"]["league_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_memberships_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_memberships_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
        ]
      }
      leagues: {
        Row: {
          created_at: string
          id: number
          name: string
          slug: string
        }
        Insert: {
          created_at?: string
          id?: never
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: never
          name?: string
          slug?: string
        }
        Relationships: []
      }
      lineup_entry: {
        Row: {
          certainty: string
          evidence: string | null
          id: number
          is_starter: boolean
          method: string | null
          options: Json | null
          player_id: number | null
          points: number | null
          position: string | null
          slot: string | null
          team_id: number
          week: number
        }
        Insert: {
          certainty?: string
          evidence?: string | null
          id?: number
          is_starter: boolean
          method?: string | null
          options?: Json | null
          player_id?: number | null
          points?: number | null
          position?: string | null
          slot?: string | null
          team_id: number
          week: number
        }
        Update: {
          certainty?: string
          evidence?: string | null
          id?: number
          is_starter?: boolean
          method?: string | null
          options?: Json | null
          player_id?: number | null
          points?: number | null
          position?: string | null
          slot?: string | null
          team_id?: number
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "lineup_entry_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "player"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lineup_entry_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "game_detail"
            referencedColumns: ["away_team_id"]
          },
          {
            foreignKeyName: "lineup_entry_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "game_detail"
            referencedColumns: ["home_team_id"]
          },
          {
            foreignKeyName: "lineup_entry_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lineup_entry_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_season"
            referencedColumns: ["team_id"]
          },
        ]
      }
      manager: {
        Row: {
          created_at: string
          discord_user_id: string | null
          id: number
          is_active: boolean
          name: string
        }
        Insert: {
          created_at?: string
          discord_user_id?: string | null
          id?: number
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          discord_user_id?: string | null
          id?: number
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      missed_meal: {
        Row: {
          discord_message_id: string | null
          id: number
          meal: string
          meal_date: string
          sentence_id: number
          shamed_at: string
        }
        Insert: {
          discord_message_id?: string | null
          id?: number
          meal: string
          meal_date: string
          sentence_id: number
          shamed_at?: string
        }
        Update: {
          discord_message_id?: string | null
          id?: number
          meal?: string
          meal_date?: string
          sentence_id?: number
          shamed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "missed_meal_sentence_id_fkey"
            columns: ["sentence_id"]
            isOneToOne: false
            referencedRelation: "hot_dog_sentence"
            referencedColumns: ["id"]
          },
        ]
      }
      music_history: {
        Row: {
          album_art_url: string
          apple_music_url: string
          artist: string
          blurb: string | null
          created_at: string
          id: number
          spotify_url: string | null
          title: string
          type: string
          vinyl_url: string | null
        }
        Insert: {
          album_art_url: string
          apple_music_url: string
          artist: string
          blurb?: string | null
          created_at?: string
          id?: number
          spotify_url?: string | null
          title: string
          type: string
          vinyl_url?: string | null
        }
        Update: {
          album_art_url?: string
          apple_music_url?: string
          artist?: string
          blurb?: string | null
          created_at?: string
          id?: number
          spotify_url?: string | null
          title?: string
          type?: string
          vinyl_url?: string | null
        }
        Relationships: []
      }
      player: {
        Row: {
          birth_date: string | null
          created_at: string
          espn_id: number | null
          gsis_id: string | null
          headshot_path: string | null
          id: number
          link_method: string | null
          name: string
          position: string
          sleeper_id: string | null
        }
        Insert: {
          birth_date?: string | null
          created_at?: string
          espn_id?: number | null
          gsis_id?: string | null
          headshot_path?: string | null
          id?: number
          link_method?: string | null
          name: string
          position: string
          sleeper_id?: string | null
        }
        Update: {
          birth_date?: string | null
          created_at?: string
          espn_id?: number | null
          gsis_id?: string | null
          headshot_path?: string | null
          id?: number
          link_method?: string | null
          name?: string
          position?: string
          sleeper_id?: string | null
        }
        Relationships: []
      }
      player_link_review: {
        Row: {
          candidates: Json
          created_at: string
          id: number
          name: string
          resolved_player_id: number | null
          source: string
          source_id: string
        }
        Insert: {
          candidates?: Json
          created_at?: string
          id?: number
          name: string
          resolved_player_id?: number | null
          source: string
          source_id: string
        }
        Update: {
          candidates?: Json
          created_at?: string
          id?: number
          name?: string
          resolved_player_id?: number | null
          source?: string
          source_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_link_review_resolved_player_id_fkey"
            columns: ["resolved_player_id"]
            isOneToOne: false
            referencedRelation: "player"
            referencedColumns: ["id"]
          },
        ]
      }
      player_week: {
        Row: {
          blk_kick: number | null
          calculated_points: number
          def_4_and_stop: number | null
          def_fum_rec: number | null
          def_int: number | null
          def_td: number | null
          fgm_0_39: number | null
          fgm_40_49: number | null
          fgm_50p: number | null
          fgm_yds: number | null
          fgmiss: number | null
          fum_lost: number | null
          fum_rec_td: number | null
          kr_yd: number | null
          nfl_team: string | null
          opponent: string | null
          pass_2pt: number | null
          pass_att: number | null
          pass_cmp: number | null
          pass_int: number | null
          pass_td: number | null
          pass_yd: number | null
          player_id: number
          pr_yd: number | null
          pts_allow: number | null
          rec: number | null
          rec_2pt: number | null
          rec_td: number | null
          rec_tgt: number | null
          rec_yd: number | null
          rush_2pt: number | null
          rush_att: number | null
          rush_td: number | null
          rush_yd: number | null
          sack: number | null
          safe: number | null
          source: string
          st_ff: number | null
          st_fum_rec: number | null
          st_td: number | null
          week: number
          xpm: number | null
          xpmiss: number | null
          yds_allow: number | null
          year: number
        }
        Insert: {
          blk_kick?: number | null
          calculated_points: number
          def_4_and_stop?: number | null
          def_fum_rec?: number | null
          def_int?: number | null
          def_td?: number | null
          fgm_0_39?: number | null
          fgm_40_49?: number | null
          fgm_50p?: number | null
          fgm_yds?: number | null
          fgmiss?: number | null
          fum_lost?: number | null
          fum_rec_td?: number | null
          kr_yd?: number | null
          nfl_team?: string | null
          opponent?: string | null
          pass_2pt?: number | null
          pass_att?: number | null
          pass_cmp?: number | null
          pass_int?: number | null
          pass_td?: number | null
          pass_yd?: number | null
          player_id: number
          pr_yd?: number | null
          pts_allow?: number | null
          rec?: number | null
          rec_2pt?: number | null
          rec_td?: number | null
          rec_tgt?: number | null
          rec_yd?: number | null
          rush_2pt?: number | null
          rush_att?: number | null
          rush_td?: number | null
          rush_yd?: number | null
          sack?: number | null
          safe?: number | null
          source: string
          st_ff?: number | null
          st_fum_rec?: number | null
          st_td?: number | null
          week: number
          xpm?: number | null
          xpmiss?: number | null
          yds_allow?: number | null
          year: number
        }
        Update: {
          blk_kick?: number | null
          calculated_points?: number
          def_4_and_stop?: number | null
          def_fum_rec?: number | null
          def_int?: number | null
          def_td?: number | null
          fgm_0_39?: number | null
          fgm_40_49?: number | null
          fgm_50p?: number | null
          fgm_yds?: number | null
          fgmiss?: number | null
          fum_lost?: number | null
          fum_rec_td?: number | null
          kr_yd?: number | null
          nfl_team?: string | null
          opponent?: string | null
          pass_2pt?: number | null
          pass_att?: number | null
          pass_cmp?: number | null
          pass_int?: number | null
          pass_td?: number | null
          pass_yd?: number | null
          player_id?: number
          pr_yd?: number | null
          pts_allow?: number | null
          rec?: number | null
          rec_2pt?: number | null
          rec_td?: number | null
          rec_tgt?: number | null
          rec_yd?: number | null
          rush_2pt?: number | null
          rush_att?: number | null
          rush_td?: number | null
          rush_yd?: number | null
          sack?: number | null
          safe?: number | null
          source?: string
          st_ff?: number | null
          st_fum_rec?: number | null
          st_td?: number | null
          week?: number
          xpm?: number | null
          xpmiss?: number | null
          yds_allow?: number | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "player_week_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "player"
            referencedColumns: ["id"]
          },
        ]
      }
      rule_submissions: {
        Row: {
          content: string
          created_at: string
          deleted_at: string | null
          id: number
          league_id: number
          manager_id: number
          updated_at: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          deleted_at?: string | null
          id?: never
          league_id: number
          manager_id: number
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          deleted_at?: string | null
          id?: never
          league_id?: number
          manager_id?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rule_submissions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rule_submissions_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
        ]
      }
      season: {
        Row: {
          champ: number | null
          created_at: string | null
          current_week: number | null
          divisions: number
          last_synced_at: string | null
          platform: string | null
          playoff_team_count: number
          regular_season_weeks: number
          roster_slots: string[] | null
          status: string
          toilet_bowl_loser: number | null
          total_weeks: number | null
          trade_deadline_week: number | null
          waiver_budget: number | null
          year: number
        }
        Insert: {
          champ?: number | null
          created_at?: string | null
          current_week?: number | null
          divisions: number
          last_synced_at?: string | null
          platform?: string | null
          playoff_team_count: number
          regular_season_weeks: number
          roster_slots?: string[] | null
          status?: string
          toilet_bowl_loser?: number | null
          total_weeks?: number | null
          trade_deadline_week?: number | null
          waiver_budget?: number | null
          year: number
        }
        Update: {
          champ?: number | null
          created_at?: string | null
          current_week?: number | null
          divisions?: number
          last_synced_at?: string | null
          platform?: string | null
          playoff_team_count?: number
          regular_season_weeks?: number
          roster_slots?: string[] | null
          status?: string
          toilet_bowl_loser?: number | null
          total_weeks?: number | null
          trade_deadline_week?: number | null
          waiver_budget?: number | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "season_champ_fkey"
            columns: ["champ"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_toilet_bowl_loser_fkey"
            columns: ["toilet_bowl_loser"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
        ]
      }
      season_scoring: {
        Row: {
          points: number
          stat: string
          year: number
        }
        Insert: {
          points: number
          stat: string
          year: number
        }
        Update: {
          points?: number
          stat?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "season_scoring_year_fkey"
            columns: ["year"]
            isOneToOne: false
            referencedRelation: "season"
            referencedColumns: ["year"]
          },
        ]
      }
      tds_assignments: {
        Row: {
          created_at: string
          entity_id: number
          id: number
          participant_id: number
          reassigned_at: string | null
          reassignment_reason: string | null
          sport_id: number
          tier_index: number | null
          tier_slot: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          entity_id: number
          id?: never
          participant_id: number
          reassigned_at?: string | null
          reassignment_reason?: string | null
          sport_id: number
          tier_index?: number | null
          tier_slot?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          entity_id?: number
          id?: never
          participant_id?: number
          reassigned_at?: string | null
          reassignment_reason?: string | null
          sport_id?: number
          tier_index?: number | null
          tier_slot?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tds_assignments_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "tds_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tds_assignments_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "tds_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tds_assignments_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "tds_sports"
            referencedColumns: ["id"]
          },
        ]
      }
      tds_entities: {
        Row: {
          created_at: string
          id: number
          image_url: string | null
          name: string
          source_ids: Json
          sport_id: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: never
          image_url?: string | null
          name: string
          source_ids?: Json
          sport_id: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: never
          image_url?: string | null
          name?: string
          source_ids?: Json
          sport_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tds_entities_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "tds_sports"
            referencedColumns: ["id"]
          },
        ]
      }
      tds_manual_scores: {
        Row: {
          created_at: string
          created_by: string | null
          id: number
          participant_id: number
          points: number
          reason: string
          sport_id: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: never
          participant_id: number
          points: number
          reason: string
          sport_id: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: never
          participant_id?: number
          points?: number
          reason?: string
          sport_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tds_manual_scores_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "tds_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tds_manual_scores_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "tds_sports"
            referencedColumns: ["id"]
          },
        ]
      }
      tds_participants: {
        Row: {
          created_at: string
          display_name: string
          id: number
          manager_id: number | null
          season_id: number
        }
        Insert: {
          created_at?: string
          display_name: string
          id?: never
          manager_id?: number | null
          season_id: number
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: never
          manager_id?: number | null
          season_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "tds_participants_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tds_participants_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "tds_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      tds_seasons: {
        Row: {
          created_at: string
          cutoff_date: string
          id: number
          locked_at: string | null
          locked_inputs: Json | null
          name: string
          rng_seed: string | null
          updated_at: string
          year: number
        }
        Insert: {
          created_at?: string
          cutoff_date: string
          id?: never
          locked_at?: string | null
          locked_inputs?: Json | null
          name: string
          rng_seed?: string | null
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          cutoff_date?: string
          id?: never
          locked_at?: string | null
          locked_inputs?: Json | null
          name?: string
          rng_seed?: string | null
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      tds_snapshots: {
        Row: {
          error: string | null
          fetched_at: string
          id: number
          payload: Json | null
          snapshot_date: string
          sport_id: number
          status: Database["public"]["Enums"]["tds_snapshot_status"]
        }
        Insert: {
          error?: string | null
          fetched_at?: string
          id?: never
          payload?: Json | null
          snapshot_date: string
          sport_id: number
          status?: Database["public"]["Enums"]["tds_snapshot_status"]
        }
        Update: {
          error?: string | null
          fetched_at?: string
          id?: never
          payload?: Json | null
          snapshot_date?: string
          sport_id?: number
          status?: Database["public"]["Enums"]["tds_snapshot_status"]
        }
        Relationships: [
          {
            foreignKeyName: "tds_snapshots_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "tds_sports"
            referencedColumns: ["id"]
          },
        ]
      }
      tds_sports: {
        Row: {
          created_at: string
          id: number
          metric_mode: Database["public"]["Enums"]["tds_metric_mode"]
          name: string
          odds_board: Json | null
          revealed_at: string | null
          season_id: number
          sport_index: number
          sport_key: string
          status: Database["public"]["Enums"]["tds_sport_status"]
          tier_basis: string | null
          tiers: Json | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: never
          metric_mode: Database["public"]["Enums"]["tds_metric_mode"]
          name: string
          odds_board?: Json | null
          revealed_at?: string | null
          season_id: number
          sport_index: number
          sport_key: string
          status?: Database["public"]["Enums"]["tds_sport_status"]
          tier_basis?: string | null
          tiers?: Json | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: never
          metric_mode?: Database["public"]["Enums"]["tds_metric_mode"]
          name?: string
          odds_board?: Json | null
          revealed_at?: string | null
          season_id?: number
          sport_index?: number
          sport_key?: string
          status?: Database["public"]["Enums"]["tds_sport_status"]
          tier_basis?: string | null
          tiers?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tds_sports_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "tds_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      tds_standings: {
        Row: {
          created_at: string
          entity_id: number
          id: number
          metric_value: number | null
          rank: number
          snapshot_id: number
        }
        Insert: {
          created_at?: string
          entity_id: number
          id?: never
          metric_value?: number | null
          rank: number
          snapshot_id: number
        }
        Update: {
          created_at?: string
          entity_id?: number
          id?: never
          metric_value?: number | null
          rank?: number
          snapshot_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "tds_standings_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "tds_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tds_standings_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: false
            referencedRelation: "tds_snapshots"
            referencedColumns: ["id"]
          },
        ]
      }
      team: {
        Row: {
          created_at: string
          division: number
          draft_position: number | null
          id: number
          logo: string | null
          logo_original_path: string | null
          logo_path: string | null
          made_playoffs: boolean
          manager: number
          platform_team_id: number | null
          playoff_seed: number | null
          team_name: string
          trades: number | null
          transactions: number | null
          year: number
        }
        Insert: {
          created_at?: string
          division: number
          draft_position?: number | null
          id?: number
          logo?: string | null
          logo_original_path?: string | null
          logo_path?: string | null
          made_playoffs: boolean
          manager: number
          platform_team_id?: number | null
          playoff_seed?: number | null
          team_name: string
          trades?: number | null
          transactions?: number | null
          year: number
        }
        Update: {
          created_at?: string
          division?: number
          draft_position?: number | null
          id?: number
          logo?: string | null
          logo_original_path?: string | null
          logo_path?: string | null
          made_playoffs?: boolean
          manager?: number
          platform_team_id?: number | null
          playoff_seed?: number | null
          team_name?: string
          trades?: number | null
          transactions?: number | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "team_manager_fkey"
            columns: ["manager"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_year_fkey"
            columns: ["year"]
            isOneToOne: false
            referencedRelation: "season"
            referencedColumns: ["year"]
          },
        ]
      }
      top_100_albums: {
        Row: {
          album: string
          apple_music_url: string | null
          artist: string
          artwork_url: string
          genre: string
          id: number
          release_date: string
          spotify_url: string | null
          tier: string
        }
        Insert: {
          album: string
          apple_music_url?: string | null
          artist: string
          artwork_url: string
          genre: string
          id?: number
          release_date: string
          spotify_url?: string | null
          tier: string
        }
        Update: {
          album?: string
          apple_music_url?: string | null
          artist?: string
          artwork_url?: string
          genre?: string
          id?: number
          release_date?: string
          spotify_url?: string | null
          tier?: string
        }
        Relationships: []
      }
      town_hall_answer_options: {
        Row: {
          created_at: string
          display_order: number
          id: number
          is_status_quo: boolean
          label: string
          question_id: number
        }
        Insert: {
          created_at?: string
          display_order?: number
          id?: never
          is_status_quo?: boolean
          label: string
          question_id: number
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: never
          is_status_quo?: boolean
          label?: string
          question_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "town_hall_answer_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "town_hall_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      town_hall_ballots: {
        Row: {
          closes_at: string | null
          created_at: string
          created_by: string | null
          id: number
          league_id: number
          opens_at: string | null
          published_at: string | null
          results_visible: boolean
          status: Database["public"]["Enums"]["town_hall_ballot_status"]
          title: string
        }
        Insert: {
          closes_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          league_id: number
          opens_at?: string | null
          published_at?: string | null
          results_visible?: boolean
          status?: Database["public"]["Enums"]["town_hall_ballot_status"]
          title?: string
        }
        Update: {
          closes_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          league_id?: number
          opens_at?: string | null
          published_at?: string | null
          results_visible?: boolean
          status?: Database["public"]["Enums"]["town_hall_ballot_status"]
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_hall_ballots_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
        ]
      }
      town_hall_questions: {
        Row: {
          ballot_id: number
          created_at: string
          display_order: number
          id: number
          is_required: boolean
          prompt: string
          section: string
        }
        Insert: {
          ballot_id: number
          created_at?: string
          display_order?: number
          id?: never
          is_required?: boolean
          prompt: string
          section?: string
        }
        Update: {
          ballot_id?: number
          created_at?: string
          display_order?: number
          id?: never
          is_required?: boolean
          prompt?: string
          section?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_hall_questions_ballot_id_fkey"
            columns: ["ballot_id"]
            isOneToOne: false
            referencedRelation: "town_hall_ballots"
            referencedColumns: ["id"]
          },
        ]
      }
      town_hall_responses: {
        Row: {
          ballot_id: number
          created_at: string
          id: number
          league_id: number
          manager_id: number
          option_id: number
          question_id: number
          updated_at: string
          user_id: string
        }
        Insert: {
          ballot_id: number
          created_at?: string
          id?: never
          league_id: number
          manager_id: number
          option_id: number
          question_id: number
          updated_at?: string
          user_id: string
        }
        Update: {
          ballot_id?: number
          created_at?: string
          id?: never
          league_id?: number
          manager_id?: number
          option_id?: number
          question_id?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "town_hall_responses_ballot_id_fkey"
            columns: ["ballot_id"]
            isOneToOne: false
            referencedRelation: "town_hall_ballots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_hall_responses_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_hall_responses_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_hall_responses_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "town_hall_answer_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "town_hall_responses_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "town_hall_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction: {
        Row: {
          bid: number | null
          id: number
          occurred_at: string
          source_id: string
          status: string
          type: string
          week: number
          year: number
        }
        Insert: {
          bid?: number | null
          id?: number
          occurred_at: string
          source_id: string
          status: string
          type: string
          week: number
          year: number
        }
        Update: {
          bid?: number | null
          id?: number
          occurred_at?: string
          source_id?: string
          status?: string
          type?: string
          week?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "transaction_year_fkey"
            columns: ["year"]
            isOneToOne: false
            referencedRelation: "season"
            referencedColumns: ["year"]
          },
        ]
      }
      transaction_item: {
        Row: {
          faab: number | null
          from_team_id: number | null
          id: number
          player_id: number | null
          to_team_id: number | null
          transaction_id: number
        }
        Insert: {
          faab?: number | null
          from_team_id?: number | null
          id?: number
          player_id?: number | null
          to_team_id?: number | null
          transaction_id: number
        }
        Update: {
          faab?: number | null
          from_team_id?: number | null
          id?: number
          player_id?: number | null
          to_team_id?: number | null
          transaction_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "transaction_item_from_team_id_fkey"
            columns: ["from_team_id"]
            isOneToOne: false
            referencedRelation: "game_detail"
            referencedColumns: ["away_team_id"]
          },
          {
            foreignKeyName: "transaction_item_from_team_id_fkey"
            columns: ["from_team_id"]
            isOneToOne: false
            referencedRelation: "game_detail"
            referencedColumns: ["home_team_id"]
          },
          {
            foreignKeyName: "transaction_item_from_team_id_fkey"
            columns: ["from_team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_item_from_team_id_fkey"
            columns: ["from_team_id"]
            isOneToOne: false
            referencedRelation: "team_season"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "transaction_item_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "player"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_item_to_team_id_fkey"
            columns: ["to_team_id"]
            isOneToOne: false
            referencedRelation: "game_detail"
            referencedColumns: ["away_team_id"]
          },
          {
            foreignKeyName: "transaction_item_to_team_id_fkey"
            columns: ["to_team_id"]
            isOneToOne: false
            referencedRelation: "game_detail"
            referencedColumns: ["home_team_id"]
          },
          {
            foreignKeyName: "transaction_item_to_team_id_fkey"
            columns: ["to_team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_item_to_team_id_fkey"
            columns: ["to_team_id"]
            isOneToOne: false
            referencedRelation: "team_season"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "transaction_item_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transaction"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      game_detail: {
        Row: {
          away_logo: string | null
          away_logo_path: string | null
          away_manager_id: number | null
          away_manager_name: string | null
          away_score: number | null
          away_seed: number | null
          away_team: string | null
          away_team_id: number | null
          high_point: string | null
          home_logo: string | null
          home_logo_path: string | null
          home_manager_id: number | null
          home_manager_name: string | null
          home_score: number | null
          home_seed: number | null
          home_team: string | null
          home_team_id: number | null
          is_bye_week: boolean | null
          is_playoffs: boolean | null
          is_toilet_bowl: boolean | null
          is_winners_bracket: boolean | null
          low_point: string | null
          week: number | null
          winning_manager_id: number | null
          year: number | null
        }
        Relationships: [
          {
            foreignKeyName: "game_away_team_fkey"
            columns: ["away_manager_id"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_home_team_fkey"
            columns: ["home_manager_id"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_winning_team_fkey"
            columns: ["winning_manager_id"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
        ]
      }
      manager_game: {
        Row: {
          is_bye_week: boolean | null
          is_playoff_game: boolean | null
          is_regular_season: boolean | null
          is_toilet_bowl: boolean | null
          manager_id: number | null
          opponent_id: number | null
          points_against: number | null
          points_for: number | null
          tied: boolean | null
          week: number | null
          won: boolean | null
          year: number | null
        }
        Relationships: []
      }
      player_season_finish: {
        Row: {
          finish: number | null
          games: number | null
          player_id: number | null
          points: number | null
          position: string | null
          year: number | null
        }
        Relationships: [
          {
            foreignKeyName: "player_week_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "player"
            referencedColumns: ["id"]
          },
        ]
      }
      player_week_points: {
        Row: {
          nfl_team: string | null
          player_id: number | null
          points: number | null
          week: number | null
          year: number | null
        }
        Relationships: [
          {
            foreignKeyName: "player_week_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "player"
            referencedColumns: ["id"]
          },
        ]
      }
      season_scale: {
        Row: {
          league_average: number | null
          scale: number | null
          scaled_to_year: number | null
          year: number | null
        }
        Relationships: []
      }
      season_moves: {
        Row: {
          moves: number | null
          moves_known: boolean | null
          trades: number | null
          year: number | null
        }
        Relationships: [
          {
            foreignKeyName: "team_year_fkey"
            columns: ["year"]
            isOneToOne: false
            referencedRelation: "season"
            referencedColumns: ["year"]
          },
        ]
      }
      team_season: {
        Row: {
          is_toilet_bowl_loser: boolean | null
          league_points_per_game: number | null
          logo_path: string | null
          made_playoffs: boolean | null
          manager_id: number | null
          pickups: number | null
          place: number | null
          playoff_result: string | null
          playoff_seed: number | null
          points_per_game: number | null
          team_id: number | null
          team_name: string | null
          trades: number | null
          transactions: number | null
          year: number | null
        }
        Relationships: [
          {
            foreignKeyName: "team_manager_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "manager"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_year_fkey"
            columns: ["year"]
            isOneToOne: false
            referencedRelation: "season"
            referencedColumns: ["year"]
          },
        ]
      }
      week_high_low: {
        Row: {
          is_high: boolean | null
          is_low: boolean | null
          manager_id: number | null
          week: number | null
          year: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      all_time: {
        Args: never
        Returns: {
          championships: number
          high_point_weeks: number
          id: number
          is_active: boolean
          low_point_weeks: number
          name: string
          playoff_births: number
          playoff_games: number
          playoff_wins: number
          toilet_bowl_losses: number
          total_games: number
          total_points_against: number
          total_points_for: number
          total_seasons: number
          total_ties: number
          total_wins: number
          trades: number
          transactions: number
        }[]
      }
      fantasy_week_times: {
        Args: { season_year: number; week_number: number }
        Returns: {
          kickoff: string
          over: string
          sunday: string
        }[]
      }
      head_to_head: {
        Args: { team_one: number; team_two: number }
        Returns: {
          championships: number
          high_point_weeks: number
          id: number
          low_point_weeks: number
          name: string
          playoff_births: number
          playoff_games: number
          playoff_wins: number
          total_games: number
          total_points_against: number
          total_points_for: number
          total_seasons: number
          total_ties: number
          total_wins: number
          trades: number
          transactions: number
        }[]
      }
      head_to_head_matchups: {
        Args: { team_one: number; team_two: number }
        Returns: {
          away_logo: string | null
          away_logo_path: string | null
          away_manager_id: number | null
          away_manager_name: string | null
          away_score: number | null
          away_seed: number | null
          away_team: string | null
          away_team_id: number | null
          high_point: string | null
          home_logo: string | null
          home_logo_path: string | null
          home_manager_id: number | null
          home_manager_name: string | null
          home_score: number | null
          home_seed: number | null
          home_team: string | null
          home_team_id: number | null
          is_bye_week: boolean | null
          is_playoffs: boolean | null
          is_toilet_bowl: boolean | null
          is_winners_bracket: boolean | null
          low_point: string | null
          week: number | null
          winning_manager_id: number | null
          year: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "game_detail"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      hot_dog_is_original_path: {
        Args: { p_path: string; p_sentence_id: number }
        Returns: boolean
      }
      hot_dog_object_exists: { Args: { p_path: string }; Returns: boolean }
      league_records: {
        Args: { adjusted?: boolean }
        Returns: {
          games: number
          league_average: number
          manager_id: number
          manager_name: string
          opponent_id: number
          opponent_name: string
          opponent_points: number
          place: number
          points: number
          record: string
          scored_value: number
          ties: number
          title_years: number[]
          total_margin: number
          total_seasons: number
          trades: number
          value: number
          week: number
          wins: number
          year: number
        }[]
      }
      league_standings: {
        Args: never
        Returns: {
          adjusted_points_vs_average: number
          finished_seasons: number
          high_point_weeks: number
          id: number
          is_active: boolean
          low_point_weeks: number
          name: string
          pickups_per_season: number
          playoff_games: number
          playoff_trips: number
          playoff_wins: number
          points_vs_average: number
          title_years: number[]
          toilet_bowl_years: number[]
          total_games: number
          total_seasons: number
          total_ties: number
          total_wins: number
          trades: number
          transactions: number
          win_pct: number
        }[]
      }
      manager_seasons: {
        Args: { manager_id: number }
        Returns: {
          high_point_weeks: number
          is_champion: boolean
          is_toilet_bowl_loser: boolean
          logo: string
          logo_path: string
          low_point_weeks: number
          playoff_games: number
          playoff_seed: number
          playoff_wins: number
          status: string
          team_id: number
          team_name: string
          total_games: number
          total_points_against: number
          total_points_for: number
          total_ties: number
          total_wins: number
          year: number
        }[]
      }
      manager_top_players: {
        Args: { manager_id: number; top_count?: number }
        Returns: {
          headshot_path: string
          nfl_team: string
          place: number
          player_id: number
          player_name: string
          position: string
          seasons: Json
          start_points: number
          starts: number
        }[]
      }
      matchup_box_score: {
        Args: { manager_id: number; season_year: number; selected_week: number }
        Returns: {
          certainty: string
          evidence: string
          finish: number
          headshot_path: string
          is_home: boolean
          is_starter: boolean
          manager_id_out: number
          nfl_team: string
          opponent: string
          options: Json
          player_id: number
          player_name: string
          points: number
          position: string
          season_points: number
          slot: string
          stats: Json
          team_id: number
        }[]
      }
      move_during_week: { Args: { move_id: number }; Returns: number }
      opponents: {
        Args: { manager_id: number }
        Returns: {
          id: number
          name: string
          total_games: number
          total_ties: number
          total_wins: number
        }[]
      }
      player_career: {
        Args: { player: number }
        Returns: {
          acquired_by: string
          acquired_week: number
          bench_points: number
          bench_weeks: number
          best_start: number
          draft_pick: number
          draft_round: number
          finish: number
          from_manager_id: number
          from_manager_name: string
          full_rosters_known: boolean
          inferred_starts: number
          logo_path: string
          manager_id: number
          manager_name: string
          nfl_team: string
          position: string
          season_bench_points: number
          season_games: number
          season_no_team_points: number
          season_points: number
          season_start_points: number
          season_unstarted_points: number
          start_points: number
          starts: number
          team_id: number
          team_name: string
          waiver_bid: number
          weeks: number[]
          year: number
        }[]
      }
      player_moves: {
        Args: { player: number; season_year?: number }
        Returns: {
          also_moved: Json
          bid: number
          draft_pick: number
          draft_round: number
          during_week: number
          from_manager_id: number
          from_manager_name: string
          occurred_at: string
          to_manager_id: number
          to_manager_name: string
          type: string
          week: number
          year: number
        }[]
      }
      player_nfl_team: {
        Args: { player: number; season_year?: number }
        Returns: string
      }
      player_search: {
        Args: {
          name_query?: string
          page_offset?: number
          page_size?: number
          position_filter?: string
        }
        Returns: {
          best_finish: number
          best_finish_year: number
          headshot_path: string
          managers: number
          nfl_team: string
          player_id: number
          player_name: string
          position: string
          start_points: number
          starts: number
          total_count: number
        }[]
      }
      player_season: {
        Args: { player: number; season_year: number }
        Returns: {
          certainty: string
          is_starter: boolean
          manager_id: number
          manager_name: string
          nfl_team: string
          opponent: string
          points: number
          stats: Json
          team_id: number
          team_name: string
          week: number
        }[]
      }
      roster_history: {
        Args: { player: number }
        Returns: {
          first_week: number
          full_rosters_known: boolean
          last_week: number
          manager_id: number
          manager_name: string
          start_points: number
          starts: number
          team_id: number
          team_name: string
          year: number
        }[]
      }
      refresh_fantasy_stats: { Args: never; Returns: undefined }
      season_details: {
        Args: { season_year: number }
        Returns: {
          championships: number
          high_point_weeks: number
          logo: string
          logo_path: string
          low_point_weeks: number
          manager_id: number
          manager_name: string
          playoff_games: number
          playoff_seed: number
          playoff_wins: number
          status: string
          team_id: number
          team_name: string
          toilet_bowl_losses: number
          total_games: number
          total_points_against: number
          total_points_for: number
          total_ties: number
          total_wins: number
        }[]
      }
      season_draft: {
        Args: { season_year: number }
        Returns: {
          finish: number
          headshot_path: string
          logo_path: string
          manager_id: number
          manager_name: string
          nfl_team: string
          overall_pick: number
          pick_in_round: number
          player_id: number
          player_name: string
          position: string
          round: number
          season_points: number
          team_id: number
          team_name: string
        }[]
      }
      season_waiver_bids: {
        Args: { season_year: number }
        Returns: {
          bid: number
          during_week: number
          finish: number
          headshot_path: string
          manager_id: number
          manager_name: string
          nfl_team: string
          occurred_at: string
          player_id: number
          player_name: string
          position: string
          season_points: number
          start_points_after: number
          start_weeks_after: number[]
          starts_after: number
          transaction_id: number
          week: number
        }[]
      }
      starts_after_move: {
        Args: { move_id: number; player: number; to_team: number }
        Returns: {
          points: number
          starts: number
          weeks: number[]
        }[]
      }
      tds_scoreboard: {
        Args: { p_season_year: number }
        Returns: {
          display_name: string
          manager_id: number
          participant_id: number
          sports: Json
          total_points: number
        }[]
      }
      tds_sport_scores: {
        Args: { p_season_year: number; p_sport_key: string }
        Returns: {
          base_points: number
          display_name: string
          entity_id: number
          entity_image_url: string
          entity_name: string
          fetched_at: string
          metric_value: number
          ordinal: number
          overridden: boolean
          override_reason: string
          participant_id: number
          points: number
          real_rank: number
          reassigned: boolean
          reassignment_reason: string
          snapshot_date: string
        }[]
      }
      team_top_players: {
        Args: { manager_id?: number; season_year?: number; top_count?: number }
        Returns: {
          finish: number
          headshot_path: string
          nfl_team: string
          place: number
          player_id: number
          player_name: string
          position: string
          season_points: number
          start_points: number
          starts: number
          team_id: number
          team_manager_id: number
          year: number
        }[]
      }
      trade_history: {
        Args: { season_year?: number }
        Returns: {
          during_week: number
          faab: number
          finish: number
          from_manager_id: number
          from_manager_name: string
          headshot_path: string
          nfl_team: string
          occurred_at: string
          player_id: number
          player_name: string
          position: string
          season_points: number
          start_points_after: number
          start_weeks_after: number[]
          starts_after: number
          to_manager_id: number
          to_manager_name: string
          transaction_id: number
          week: number
          year: number
        }[]
      }
      week_matchups: {
        Args: { season_year: number; selected_week: number }
        Returns: {
          away_logo: string | null
          away_logo_path: string | null
          away_manager_id: number | null
          away_manager_name: string | null
          away_score: number | null
          away_seed: number | null
          away_team: string | null
          away_team_id: number | null
          high_point: string | null
          home_logo: string | null
          home_logo_path: string | null
          home_manager_id: number | null
          home_manager_name: string | null
          home_score: number | null
          home_seed: number | null
          home_team: string | null
          home_team_id: number | null
          is_bye_week: boolean | null
          is_playoffs: boolean | null
          is_toilet_bowl: boolean | null
          is_winners_bracket: boolean | null
          low_point: string | null
          week: number | null
          winning_manager_id: number | null
          year: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "game_detail"
          isOneToOne: false
          isSetofReturn: true
        }
      }
    }
    Enums: {
      league_role: "commissioner" | "manager"
      tds_metric_mode: "live" | "final_prior"
      tds_snapshot_status: "good" | "failed"
      tds_sport_status: "pending" | "counting" | "final"
      town_hall_ballot_status:
        | "draft"
        | "open"
        | "closed"
        | "upcoming"
        | "finished"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      league_role: ["commissioner", "manager"],
      tds_metric_mode: ["live", "final_prior"],
      tds_snapshot_status: ["good", "failed"],
      tds_sport_status: ["pending", "counting", "final"],
      town_hall_ballot_status: [
        "draft",
        "open",
        "closed",
        "upcoming",
        "finished",
      ],
    },
  },
} as const

