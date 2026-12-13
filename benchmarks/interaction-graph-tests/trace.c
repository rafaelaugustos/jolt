#include "JoltInteractionCore.h"
#include <stdio.h>

static void events(JoltGraph *graph) {
    if (!graph->queued) return;
    printf("E");
    for (int i = 0; i < graph->queued; i++) printf(" %.17g", graph->queue[i]);
    printf("\n");
    graph->queued = 0;
}

int main(void) {
    int count;
    if (scanf("%d", &count) != 1) return 2;
    double *packed = malloc(sizeof(double) * (count > 0 ? count : 1));
    for (int i = 0; i < count; i++) if (scanf("%lf", &packed[i]) != 1) return 2;
    JoltGraph *graph = JoltGraphCreate(packed, count);
    free(packed);
    if (!graph) { printf("invalid\n"); return 1; }
    char command[2];
    while (scanf("%1s", command) == 1) {
        int input, flag;
        double dx, dy, vx, vy, seconds;
        switch (command[0]) {
            case 'c': scanf("%d %d", &input, &flag); JoltGraphContact(graph, input, flag); break;
            case 'b': scanf("%d", &input); JoltGraphBegin(graph, input); break;
            case 'm': scanf("%d %lf %lf %lf %lf", &input, &dx, &dy, &vx, &vy); JoltGraphMove(graph, input, dx, dy, vx, vy); break;
            case 'e': scanf("%d %lf %lf %d", &input, &vx, &vy, &flag); JoltGraphEnd(graph, input, vx, vy, flag); break;
            case 'p': scanf("%d %d", &input, &flag); JoltGraphPress(graph, input, flag); break;
            case 'x': JoltGraphCancel(graph); break;
            case 'r': scanf("%d", &flag); graph->reduced = flag; break;
            case 's': {
                scanf("%lf", &seconds);
                int moving = JoltGraphStep(graph, seconds);
                events(graph);
                printf("S %d %ld", moving, graph->frames);
                for (int i = 0; i < graph->nodeCount; i++) printf(" %.17g %.17g", graph->nodes[i].state.position, graph->nodes[i].state.velocity);
                printf("\n");
                continue;
            }
            default: return 2;
        }
        events(graph);
    }
    JoltGraphFree(graph);
    return 0;
}
