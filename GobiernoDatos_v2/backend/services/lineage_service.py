"""Data Lineage and End-to-End Traceability Service."""

import logging
from typing import Any, Dict, List, Optional
from modulos.modulo4_linaje_trazabilidad.lineage_graph import lineage_graph_builder

logger = logging.getLogger("lineage_service")


class DataLineageService:
    """Delegates lineage graph and schema impact operations to the live BigQuery LineageGraphBuilder."""

    def get_asset_lineage_graph(
        self,
        asset_id: str,
        refresh: bool = False,
        lookback_days: int = 180,
    ) -> Optional[Dict[str, Any]]:
        """Generates a node-edge graph from real BigQuery history / catalog metadata."""
        return lineage_graph_builder.build_graph(
            asset_id,
            refresh=refresh,
            lookback_days=lookback_days,
        )

    def analyze_schema_change_impact(
        self,
        asset_id: str,
        modified_columns: List[str],
        change_type: str = "modify",
    ) -> Dict[str, Any]:
        """Calculates direct and transitive downstream assets impacted by schema modifications."""
        return lineage_graph_builder.analyze_schema_impact(
            asset_id,
            modified_columns,
            change_type=change_type,
        )


lineage_service = DataLineageService()
