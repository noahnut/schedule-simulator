package controller

import (
	"fmt"
	"schedule-simulator/model"
	"schedule-simulator/store"
	"time"
)

type DeploymentController struct {
	store *store.Store
}

func (c *DeploymentController) Reconcile(dep *model.Deployment) {
	rsName := fmt.Sprintf("%s-rs", dep.Name)
	rs, exists := c.store.GetReplicaSet(dep.Namespace, rsName)
	if !exists {
		newRS := &model.ReplicaSet{
			Name:            rsName,
			Namespace:       dep.Namespace,
			DesiredReplicas: dep.Replicas,
			Selector:        dep.Selector,
			Template:        dep.Template,
			CreatedAt:       time.Now(),
		}
		c.store.AddReplicaSet(newRS)
		c.store.SetDeploymentActiveRS(dep.Namespace, dep.Name, rsName)
		return
	}

	if rs.DesiredReplicas != dep.Replicas {
		c.store.SetReplicaSetDesired(dep.Namespace, rsName, dep.Replicas)
	}
	c.store.SetDeploymentActiveRS(dep.Namespace, dep.Name, rsName)
}
