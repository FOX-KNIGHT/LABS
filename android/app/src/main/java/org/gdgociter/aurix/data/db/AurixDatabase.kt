package org.gdgociter.aurix.data.db

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "event_snapshot")
data class EventSnapshotEntity(
    @PrimaryKey val id: String = "main",
    val stateJson: String,
    val updatedAtMs: Long,
)

@Entity(tableName = "bench_snapshots")
data class BenchSnapshotEntity(
    @PrimaryKey val id: String,
    val name: String,
    val payloadJson: String,
    val savedAtIso: String,
    val savedAtMs: Long,
)

@Entity(tableName = "sih_procurement")
data class SihProcurementEntity(
    @PrimaryKey val stageId: String,
    val bought: Boolean,
)

@Dao
interface AurixDao {
    @Query("SELECT * FROM event_snapshot WHERE id = 'main' LIMIT 1")
    suspend fun getEventSnapshot(): EventSnapshotEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun saveEventSnapshot(entity: EventSnapshotEntity)

    @Query("SELECT * FROM bench_snapshots ORDER BY savedAtMs DESC")
    fun observeBenchSnapshots(): Flow<List<BenchSnapshotEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertBenchSnapshot(entity: BenchSnapshotEntity)

    @Query("DELETE FROM bench_snapshots WHERE id = :id")
    suspend fun deleteBenchSnapshot(id: String)

    @Query("SELECT * FROM sih_procurement")
    fun observeSihProcurement(): Flow<List<SihProcurementEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun setSihStageBought(entity: SihProcurementEntity)

    @Query("DELETE FROM sih_procurement")
    suspend fun clearSihProcurement()
}

@Database(
    entities = [EventSnapshotEntity::class, BenchSnapshotEntity::class, SihProcurementEntity::class],
    version = 1,
    exportSchema = false,
)
abstract class AurixDatabase : RoomDatabase() {
    abstract fun dao(): AurixDao

    companion object {
        fun build(context: Context): AurixDatabase =
            Room.databaseBuilder(context.applicationContext, AurixDatabase::class.java, "aurix-offline.db")
                .fallbackToDestructiveMigration(dropAllTables = true)
                .build()
    }
}

